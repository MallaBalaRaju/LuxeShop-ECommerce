const client = require('prom-client');

client.collectDefaultMetrics({ register: client.register });

const httpRequestsTotal = new client.Counter({
    name: 'http_requests_total',
    help: 'Total number of HTTP requests processed',
    labelNames: ['method', 'route', 'status_code']
});

const httpRequestDuration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duration of HTTP requests in seconds',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5]
});

const httpActiveConnections = new client.Gauge({
    name: 'http_active_connections',
    help: 'Number of active HTTP connections'
});

const ordersCreatedTotal = new client.Counter({
    name: 'orders_created_total',
    help: 'Total number of orders created'
});

const userRegistrationsTotal = new client.Counter({
    name: 'user_registrations_total',
    help: 'Total number of user registrations'
});

module.exports = {
    client,
    httpRequestsTotal,
    httpRequestDuration,
    httpActiveConnections,
    ordersCreatedTotal,
    userRegistrationsTotal
};
