#cloud-config
apt:
  sources:
    docker.list:
      source: deb [arch=amd64] https://download.docker.com/linux/ubuntu $RELEASE stable
      keyid: 9DC858229FC7DD38854AE2D88D81803C0EBFCD88
      keyserver: https://download.docker.com/linux/ubuntu/gpg

package_update: true
packages:
  - ca-certificates
  - curl
  - certbot
  - docker-ce
  - docker-ce-cli
  - docker-buildx-plugin
  - docker-compose-plugin

bootcmd:
  - mkdir -p ${kong_dir}
  - mkdir -p ${kong_dir}/certs

write_files:
  - path: ${kong_dir}/kong.yaml
    permissions: "0644"
    encoding: b64
    content: ${kong_declarative_yaml_b64}

  - path: ${kong_dir}/docker-compose.yml
    permissions: "0644"
    encoding: b64
    content: ${docker_compose_yaml_b64}

  - path: ${kong_dir}/certs/kong.crt
    permissions: "0644"
    encoding: b64
    content: ${kong_crt_b64}

  - path: ${kong_dir}/certs/kong.key
    permissions: "0600"
    encoding: b64
    content: ${kong_key_b64}

  - path: /usr/local/bin/kong-stack-start.sh
    permissions: "0755"
    content: |
      #!/usr/bin/env bash
      set -euo pipefail

      for i in $(seq 1 60); do
        if docker info >/dev/null 2>&1; then
          break
        fi
        sleep 5
      done

      # Try Let's Encrypt if domain is set
      DOMAIN="${kong_public_hostname}"
      LE_EMAIL="${letsencrypt_email}"

      if [ -n "$DOMAIN" ] && [ -n "$LE_EMAIL" ] && [ "$DOMAIN" != "" ]; then
        echo "Attempting Let's Encrypt cert for $DOMAIN..."
        certbot certonly --standalone -d "$DOMAIN" \
          --non-interactive --agree-tos -m "$LE_EMAIL" \
          --preferred-challenges http 2>&1 || true

        if [ -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
          cp /etc/letsencrypt/live/$DOMAIN/fullchain.pem ${kong_dir}/certs/kong.crt
          cp /etc/letsencrypt/live/$DOMAIN/privkey.pem ${kong_dir}/certs/kong.key
          echo "Let's Encrypt cert installed."
        else
          echo "Let's Encrypt failed, using embedded self-signed cert."
        fi
      fi

      chmod 644 ${kong_dir}/certs/kong.crt
      chmod 644 ${kong_dir}/certs/kong.key

      cd ${kong_dir}
      docker compose pull
      docker compose up -d

  - path: /usr/local/bin/kong-stack-stop.sh
    permissions: "0755"
    content: |
      #!/usr/bin/env bash
      set -euo pipefail
      cd ${kong_dir}
      docker compose down

  - path: /etc/systemd/system/kong-compose.service
    permissions: "0644"
    content: |
      [Unit]
      Description=Kong Docker Compose Stack
      Wants=network-online.target docker.service
      After=network-online.target docker.service

      [Service]
      Type=oneshot
      RemainAfterExit=yes
      WorkingDirectory=${kong_dir}
      ExecStart=/usr/local/bin/kong-stack-start.sh
      ExecStop=/usr/local/bin/kong-stack-stop.sh
      TimeoutStartSec=0

      [Install]
      WantedBy=multi-user.target

runcmd:
  - chown -R azureuser:azureuser /home/azureuser
  - usermod -aG docker azureuser
  - systemctl enable docker
  - systemctl start docker
  - systemctl daemon-reload
  - systemctl enable kong-compose.service
  - systemctl start kong-compose.service
