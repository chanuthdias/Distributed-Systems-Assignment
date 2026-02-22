const axios = require("axios");

const TOTAL = 30;

async function sendJokes() {
    const requests = [];

    for (let i = 1; i <= TOTAL; i++) {
        requests.push(
            axios.post("http://localhost:3201/submit", {
                setup: `Setup ${i}`,
                punchline: `Punchline ${i}`,
                type: `Type ${i}`
            })
        );
    }

    try {
        await Promise.all(requests);
        console.log("All jokes sent successfully");
    } catch (err) {
        console.log("Error during load test:");
        console.log(err.response ? err.response.data : err.message);
    }
}

sendJokes();