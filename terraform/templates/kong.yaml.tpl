_format_version: "3.0"
_transform: true

services:
  - name: joke-service
    url: ${joke_upstream}
    routes:
      - name: joke-ui
        paths:
          - /joke
        strip_path: true
      - name: joke-api
        paths:
          - /joke-api
        strip_path: true

  - name: submit-service
    url: ${submit_upstream}
    routes:
      - name: submit-ui
        paths:
          - /submit
        strip_path: true
      - name: submit-api
        paths:
          - /submit-api
        strip_path: true

  - name: submit-doc-service
    url: ${submit_upstream}/doc
    routes:
      - name: submit-doc
        paths:
          - /submit/doc
        strip_path: true
      - name: submit-docs
        paths:
          - /docs
        strip_path: true
      - name: submit-doc-root
        paths:
          - /doc
        strip_path: true

  - name: moderate-service
    url: ${moderate_upstream}
    routes:
      - name: moderate-ui
        paths:
          - /moderate
        strip_path: true
      - name: moderate-api
        paths:
          - /moderate-api
        strip_path: true

plugins:
  - name: rate-limiting
    route: joke-api
    config:
      minute: 100
      policy: local
      fault_tolerant: true
      hide_client_headers: false
