version: '3.8'
services:
  mysql:
    image: mysql:8.0
    container_name: mysql
    environment:
      MYSQL_ROOT_PASSWORD: Chanuth_MySql
      MYSQL_DATABASE: jokedb
      MYSQL_ROOT_HOST: '%'
    ports:
      - "3306:3306"
    volumes:
      - mysql-data:/var/lib/mysql
    networks:
      default:
        ipv4_address: 10.0.1.10
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  mongodb:
    image: mongo:6
    container_name: mongodb
    profiles: ["mongo"]
    ports:
      - "27017:27017"
    volumes:
      - mongo-data:/data/db
    networks:
      default:
        ipv4_address: 10.0.1.11
    restart: unless-stopped

  joke-service:
    build: ./joke-service
    container_name: joke-service
    environment:
      DB_HOST: 10.0.1.10
      DB_PORT: 3306
      DB_USER: root
      DB_PASSWORD: Chanuth_MySql
      DB_NAME: jokedb
      DB_TYPE: ${db_type}
      PORT_JOKE: 3000
    ports:
      - "3000:3000"
    depends_on:
      mysql:
        condition: service_healthy
    networks:
      default:
        ipv4_address: 10.0.1.12
    restart: unless-stopped

  etl-service:
    build: ./etl-service
    container_name: etl-service
    environment:
      DB_HOST: 10.0.1.10
      DB_PORT: 3306
      DB_USER: root
      DB_PASSWORD: Chanuth_MySql
      DB_NAME: jokedb
      DB_TYPE: ${db_type}
      RABBITMQ_HOST: ${rabbitmq_ip}
      RABBITMQ_PORT: 5672
      RABBITMQ_USER: guest
      RABBITMQ_PASSWORD: guest
      RABBITMQ_QUEUE: moderated_queue
      PORT_ETL: 3300
    ports:
      - "3300:3300"
    depends_on:
      - mysql
      - joke-service
    networks:
      default:
        ipv4_address: 10.0.1.13
    restart: unless-stopped

networks:
  default:
    driver: bridge
    ipam:
      config:
        - subnet: 10.0.1.0/28

volumes:
  mysql-data:
  mongo-data: