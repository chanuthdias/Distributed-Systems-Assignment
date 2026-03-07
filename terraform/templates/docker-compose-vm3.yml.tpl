version: "3.7"

services:
  submit-service:
    image: ${image_submit}
    container_name: submit-service
    env_file:
      - .env
    ports:
      - "3200:3200"
    restart: unless-stopped