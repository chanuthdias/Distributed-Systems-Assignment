const swaggerJSDoc = require('swagger-jsdoc');
const swaggerDefinition = require('./swaggerDef');

const options = {
    definition: swaggerDefinition,
    apis: ['./swagger/submitDocs.js'],
};

const swaggerSpec = swaggerJSDoc(options);

module.exports = swaggerSpec;