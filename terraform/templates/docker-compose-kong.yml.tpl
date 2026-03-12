services:
  kong:
    image: kong:3.5
    container_name: kong-gateway
    environment:
      KONG_DATABASE: "off"
      KONG_DECLARATIVE_CONFIG: /kong/declarative/kong.yaml
      KONG_SSL_CERT: /kong/certs/kong.crt
      KONG_SSL_CERT_KEY: /kong/certs/kong.key
      KONG_PROXY_LISTEN: "0.0.0.0:8000, 0.0.0.0:8443 ssl"
      KONG_ADMIN_LISTEN: "off"
      KONG_LOG_LEVEL: "info"
      KONG_DNS_RESOLVER: "127.0.0.11"
      KONG_DNS_ORDER: "LAST,A,CNAME"
      KONG_DNS_VALID_TTL: "5"
    volumes:
      - ${kong_dir}/kong.yaml:/kong/declarative/kong.yaml:ro
      - ${kong_dir}/certs:/kong/certs:ro
    ports:
      - "80:8000"
      - "443:8443"
    restart: unless-stopped
