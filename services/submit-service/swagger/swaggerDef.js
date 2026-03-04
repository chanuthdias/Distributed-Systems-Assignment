module.exports = {
    openapi: '3.0.0',
    info: {
        title: 'Submit Service API',
        version: '1.0.0',
        description: `
        Asynchronous Joke Submission Service.

        Fulfils :
        - F2.1 – Asynchronous Submission
        - F2.2 – Message Queue Integration
        - F2.5 – Health Monitoring
        `
    },
    servers: [
        {
            url: 'http://localhost:3201',
            description: 'Local Development Server'
        }
    ]
};