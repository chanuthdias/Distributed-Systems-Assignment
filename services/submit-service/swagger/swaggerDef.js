module.exports = {
    openapi: "3.0.0",
    info: {
        title: "Submit Service API",
        version: "1.0.0",
        description: "Asynchronous Joke Submission Service",
    },
    servers: [
        {
            url: "http://localhost/submit-api",
            description: "Kong Gateway Route",
        },
        {
            url: "http://localhost:3200",
            description: "Direct Submit Service",
        }
    ],
};