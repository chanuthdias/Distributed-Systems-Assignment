services:
  moderate-service:
    image: ${image_moderate}
    container_name: moderate-service
    env_file:
      - .env
    environment:
      MODERATE_PORT: "3100"
    ports:
      - "3100:3100"
    volumes:
      - moderate-cache:/app/cache
    restart: unless-stopped

volumes:
  moderate-cache:
