version: '3.8'
services:
  submit-service:
    build: ./submit-service
    container_name: submit-service
    environment:
      DB_HOST: ${db_ip}
      DB_PORT: 3306
      DB_USER: root
      DB_PASSWORD: Chanuth_MySql
      DB_NAME: jokedb
      RABBITMQ_HOST: ${rabbitmq_ip}
      RABBITMQ_PORT: 5672
      RABBITMQ_USER: guest
      RABBITMQ_PASSWORD: guest
      RABBITMQ_QUEUE: submit_queue
      PORT_SUBMIT: 3200
    ports:
      - "3200:3200"
    volumes:
      - submit-cache:/cache
    networks:
      default:
        ipv4_address: 10.0.2.11
    restart: unless-stopped

networks:
  default:
    driver: bridge
    ipam:
      config:
        - subnet: 10.0.2.0/28

volumes:
  submit-cache: