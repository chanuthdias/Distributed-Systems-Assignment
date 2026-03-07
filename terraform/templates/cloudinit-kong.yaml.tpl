#cloud-config
apt:
  sources:
    docker.list:
      source: deb [arch=amd64] https://download.docker.com/linux/ubuntu $RELEASE stable
      keyid: 9DC858229FC7DD38854AE2D88D81803C0EBFCD88
      keyserver: https://download.docker.com/linux/ubuntu/gpg
      
package_update: true
packages:
  - certbot
  - openssl
  - docker-ce
  - docker-ce-cli
  - docker-buildx-plugin
  - docker-compose-plugin

write_files:
  - path: ${kong_dir}/declarative/kong.yaml
    permissions: "0644"
    encoding: b64
    content: ${kong_declarative_yaml_b64}

  - path: ${kong_dir}/docker-compose.yml
    permissions: "0644"
    encoding: b64
    content: ${docker_compose_yaml_b64}

  - path: /usr/local/bin/kong-bootstrap.sh
    permissions: "0755"
    content: |
      #!/usr/bin/env bash
      set -euxo pipefail
      mkdir -p ${kong_dir}/declarative ${kong_dir}/certs
      chown -R azureuser:azureuser ${kong_dir}
      until systemctl is-active --quiet docker; do sleep 2; done

      DOMAIN_NAME="${domain_name}"
      CERT_EMAIL="${letsencrypt_email}"

      if [ -n "$DOMAIN_NAME" ] && [ -n "$CERT_EMAIL" ]; then
        certbot certonly --standalone --non-interactive --agree-tos \
          -m "$CERT_EMAIL" -d "$DOMAIN_NAME"

        ln -sf /etc/letsencrypt/live/$DOMAIN_NAME/fullchain.pem ${kong_dir}/certs/kong.crt
        ln -sf /etc/letsencrypt/live/$DOMAIN_NAME/privkey.pem ${kong_dir}/certs/kong.key

        cat >/etc/cron.d/certbot-kong-renew <<CRON
        SHELL=/bin/bash
        PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
        17 3 * * * root docker-compose -f ${kong_dir}/docker-compose.yml stop kong && certbot renew --quiet && docker-compose -f ${kong_dir}/docker-compose.yml up -d kong
        CRON
      else
        openssl req -x509 -newkey rsa:4096 -sha256 -days 365 -nodes \
          -keyout ${kong_dir}/certs/kong.key \
          -out ${kong_dir}/certs/kong.crt \
          -subj "/CN=${kong_public_host}"
      fi

      docker-compose -f ${kong_dir}/docker-compose.yml up -d --remove-orphans

  - path: /etc/systemd/system/kong-compose.service
    permissions: "0644"
    content: |
      [Unit]
      Description=Kong Docker Compose Stack
      Wants=network-online.target docker.service
      After=network-online.target docker.service cloud-final.service

      [Service]
      Type=oneshot
      RemainAfterExit=yes
      ExecStart=/usr/local/bin/kong-bootstrap.sh
      ExecStop=/usr/bin/docker-compose -f ${kong_dir}/docker-compose.yml down
      TimeoutStartSec=0

      [Install]
      WantedBy=multi-user.target

runcmd:
  - mkdir -p ${kong_dir}/declarative ${kong_dir}/certs
  - chown -R azureuser:azureuser ${kong_dir}
  - usermod -aG docker azureuser
  - systemctl enable docker
  - systemctl start docker
  - systemctl daemon-reload
  - systemctl enable kong-compose.service
  - systemctl start kong-compose.service
