/**
 * @swagger
 * tags:
 *   - name: Submission
 *     description: Asynchronous joke submission endpoints
 */

/**
 * @swagger
 * /submit:
 *   post:
 *     summary: Submit a joke asynchronously
 *     description: |
 *       Accepts joke data and publishes it to RabbitMQ queue `submitted_jokes`.
 *       The service returns immediately without waiting for ETL processing.
 *
 *       Functional coverage:
 *       - F2.1 Asynchronous Submission
 *       - F2.2 Message Queue Integration
 *
 *     tags: [Submission]
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - setup
 *               - punchline
 *               - type
 *             properties:
 *               setup:
 *                 type: string
 *                 minLength: 5
 *                 maxLength: 255
 *                 example: Why don’t programmers like nature?
 *               punchline:
 *                 type: string
 *                 minLength: 3
 *                 maxLength: 255
 *                 example: It has too many bugs.
 *               type:
 *                 type: string
 *                 example: programming
 *
 *     responses:
 *       201:
 *         description: Joke accepted and queued successfully
 *         content:
 *           application/json:
 *             example:
 *               message: Joke submitted successfully
 *               status: queued
 *
 *       400:
 *         description: Validation error (missing or invalid fields)
 *         content:
 *           application/json:
 *             example:
 *               error: Missing fields. All fields are required
 *
 *       409:
 *         description: Duplicate joke detected
 *         content:
 *           application/json:
 *             example:
 *               error: Duplicate joke
 *
 *       500:
 *         description: Internal server error
 */

/**
 * @swagger
 * tags:
 *   - name: Discovery
 *     description: Joke discovery endpoints
 */

/**
 * @swagger
 * /types:
 *   get:
 *     summary: Get available joke types
 *     tags: [Discovery]
 *     responses:
 *       200:
 *         description: List of available joke types
 *         content:
 *           application/json:
 *             example:
 *               - programming
 *               - general
 *               - knock-knock
 *       500:
 *         description: Failed to retrieve types
 */

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Service health check
 *     description: Returns service status, RabbitMQ connection state, and last reconnection time.
 *     tags: [Monitoring]
 *     responses:
 *       200:
 *         description: Service healthy
 *         content:
 *           application/json:
 *             example:
 *               status: healthy
 *               rabbitmq: connected
 *               lastReconnect: 2026-02-22T10:22:31Z
 *       503:
 *         description: Service unhealthy
 */