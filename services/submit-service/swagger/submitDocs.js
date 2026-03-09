/**
 * @swagger
 * tags:
 *   - name: Submission
 *     description: Joke submission endpoints
 *   - name: Discovery
 *     description: Joke type discovery endpoints
 *   - name: Monitoring
 *     description: Health and status endpoints
 */

/**
 * @swagger
 * /submit:
 *   post:
 *     summary: Submit a new joke
 *     description: Submit a joke with setup, punchline, and type. The joke is queued through RabbitMQ for asynchronous processing.
 *     tags: [Submission]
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
 *                 example: Why did the student bring a ladder to class?
 *               punchline:
 *                 type: string
 *                 example: Because they wanted to go to high school.
 *               type:
 *                 type: string
 *                 example: school
 *     responses:
 *       201:
 *         description: Joke accepted and queued successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Joke submitted successfully
 *                 status:
 *                   type: string
 *                   example: queued
 *       400:
 *         description: Missing required fields
 *       503:
 *         description: RabbitMQ unavailable
 */

/**
 * @swagger
 * /types:
 *   get:
 *     summary: Get available joke types
 *     description: Returns the list of joke types currently available in cache.
 *     tags: [Discovery]
 *     responses:
 *       200:
 *         description: List of available joke types
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 types:
 *                   type: array
 *                   items:
 *                     type: string
 *                 source:
 *                   type: string
 *                   example: cache
 */

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Service health check
 *     description: Returns current service and RabbitMQ status.
 *     tags: [Monitoring]
 *     responses:
 *       200:
 *         description: Service status
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 service:
 *                   type: string
 *                   example: submit-service
 *                 status:
 *                   type: string
 *                   example: running
 *                 rabbitmq:
 *                   type: string
 *                   example: connected
 */