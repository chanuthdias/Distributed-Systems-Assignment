version: '3.8'
services:
  moderate-service:
    build: ./moderate-service
    container_name: moderate-service
    environment:
      PORT: 3000
      RABBITMQ_HOST: ${rabbitmq_ip}
      RABBITMQ_PORT: 5672
      RABBITMQ_USER: guest
      RABBITMQ_PASSWORD: guest
      SUBMIT_QUEUE: submit_queue
      MODERATED_QUEUE: moderated_queue
      TYPE_UPDATE_EXCHANGE: type_update_exchange
      TYPE_UPDATE_QUEUE: mod_type_update
    ports:
      - "80:3000"
    volumes:
      - moderate-cache:/app/cache
    networks:
      default:
        ipv4_address: 10.0.2.10
    restart: unless-stopped

networks:
  default:
    driver: bridge
    ipam:
      config:
        - subnet: 10.0.2.0/28

volumes:
  moderate-cache: