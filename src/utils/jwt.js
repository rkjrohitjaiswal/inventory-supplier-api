const jwt = require('jsonwebtoken');
const environment = require('../config/environment');

const getJwtSecret = () => {
  if (!environment.jwtSecret) throw new Error('JWT_SECRET must be configured before authentication can be used');
  return environment.jwtSecret;
};

const signAccessToken = (userId) => jwt.sign({ sub: userId.toString() }, getJwtSecret(), { expiresIn: environment.jwtExpiresIn });
const verifyAccessToken = (token) => jwt.verify(token, getJwtSecret());

module.exports = { signAccessToken, verifyAccessToken };
