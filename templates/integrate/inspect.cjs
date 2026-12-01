const config = require('./config.json')
console.log(JSON.stringify({ ...config, remoteEntry: `http://localhost:${config.port}/remoteEntry.js`, standalone: `http://localhost:${config.port}/`, exposed: './App', authentication: 'Shell session; business API validates the bearer', isolation: 'private React/router + Shadow DOM' }, null, 2))
