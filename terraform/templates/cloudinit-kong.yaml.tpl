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
  - openssl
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

      mkdir -p ${kong_dir}/certs

      if [ ! -f ${kong_dir}/certs/kong.crt ] || [ ! -f ${kong_dir}/certs/kong.key ]; then
        cat > ${kong_dir}/certs/openssl-kong.cnf <<EOF
        [req]
        distinguished_name = req_distinguished_name
        x509_extensions = v3_req
        prompt = no

        [req_distinguished_name]
        CN = ${kong_public_hostname}

        [v3_req]
        keyUsage = keyEncipherment, dataEncipherment
        extendedKeyUsage = serverAuth
        subjectAltName = @alt_names

        [alt_names]
        DNS.1 = ${kong_public_hostname}
        EOF

        openssl req -x509 -nodes -days 365 -newkey rsa:4096 \
          -keyout ${kong_dir}/certs/kong.key \
          -out ${kong_dir}/certs/kong.crt \
          -config ${kong_dir}/certs/openssl-kong.cnf \
          -extensions v3_req
      fi

      chmod 644 ${kong_dir}/certs/kong.crt
      chmod 644 ${kong_dir}/certs/kong.key
      chown root:root ${kong_dir}/certs/kong.crt ${kong_dir}/certs/kong.key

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