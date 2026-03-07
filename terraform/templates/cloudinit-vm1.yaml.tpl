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

write_files:
  - path: ${app_dir}/.env
    permissions: "0644"
    encoding: b64
    content: ${env_file_b64}

  - path: ${app_dir}/docker-compose.yml
    permissions: "0644"
    encoding: b64
    content: ${docker_compose_yaml_b64}

  - path: ${app_dir}/init.sql
    permissions: "0644"
    encoding: b64
    content: ${init_sql_b64}

  - path: /usr/local/bin/app-stack-start.sh
    permissions: "0755"
    content: |
      #!/usr/bin/env bash
      set -e
      cd ${app_dir}
      echo "${acr_password}" | docker login ${acr_login_server} -u "${acr_username}" --password-stdin
      docker compose pull
      docker compose up -d

  - path: /etc/systemd/system/app-compose.service
    permissions: "0644"
    content: |
      [Unit]
      Description=Application Docker Compose Stack
      Wants=network-online.target docker.service
      After=network-online.target docker.service cloud-final.service

      [Service]
      Type=oneshot
      RemainAfterExit=yes
      ExecStart=/usr/local/bin/app-stack-start.sh
      ExecStop=/usr/bin/docker compose -f ${app_dir}/docker-compose.yml down
      TimeoutStartSec=0

      [Install]
      WantedBy=multi-user.target

runcmd:
  - mkdir -p ${app_dir}
  - chown -R azureuser:azureuser /home/azureuser
  - usermod -aG docker azureuser
  - systemctl enable docker
  - systemctl start docker
  - systemctl daemon-reload
  - systemctl enable app-compose.service
  - systemctl start app-compose.service