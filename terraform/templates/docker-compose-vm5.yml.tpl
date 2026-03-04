version: '3.8'
services:
  kong:
    image: kong:3.5
    container_name: kong-gateway
    environment:
      KONG_DATABASE: "off"
      KONG_DECLARATIVE_CONFIG: /kong/declarative/kong.yaml
      KONG_PROXY_ACCESS_LOG: /dev/stdout
      KONG_ADMIN_ACCESS_LOG: /dev/stdout
      KONG_PROXY_LISTEN: "0.0.0.0:8000, 0.0.0.0:8443 ssl"
      KONG_ADMIN_LISTEN: "0.0.0.0:8445"
      KONG_SSL_CERT: /certs/cert.pem
      KONG_SSL_CERT_KEY: /certs/key.pem
      KONG_PLUGINS: bundled
    ports:
      - "80:8000"
      - "443:8443"
    volumes:
      - ./kong/kong.yaml:/kong/declarative/kong.yaml:ro
      - ./certs:/certs:ro
    networks:
      default:
        ipv4_address: 10.0.1.20
    healthcheck:
      test: ["CMD", "kong", "health"]
      interval: 10s
      timeout: 5s
      retries: 3
    restart: unless-stopped

networks:
  default:
    driver: bridge
    ipam:
      config:
        - subnet: 10.0.1.0/28