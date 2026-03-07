version: "3.7"

services:
  moderate-service:
    image: ${image_moderate}
    container_name: moderate-service
    env_file:
      - .env
    ports:
      - "3100:3100"
    restart: unless-stopped