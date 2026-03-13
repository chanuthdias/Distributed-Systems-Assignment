module.exports = {
    openapi: "3.0.0",
    info: {
        title: "Submit Service API",
        version: "1.0.0",
        description: "Asynchronous Joke Submission Service",
    },
    servers: [
        {
            url: "/submit-api",
            description: "Via Kong Gateway",
        },
        {
            url: "/",
            description: "Direct Access",
        }
    ],
};