services:
  submit-service:
    image: ${image_submit}
    container_name: submit-service
    env_file:
      - .env
    environment:
      SUBMIT_PORT: "3200"
    ports:
      - "3200:3200"
    volumes:
      - submit-cache:/app/cache
    restart: unless-stopped

volumes:
  submit-cache:
