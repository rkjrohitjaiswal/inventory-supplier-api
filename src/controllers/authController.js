const User = require('../models/User');
const AppError = require('../utils/AppError');
const { signAccessToken } = require('../utils/jwt');

const serializeUser = (user) => ({ id: user.id, name: user.name, email: user.email, role: user.role, isActive: user.isActive, createdAt: user.createdAt, updatedAt: user.updatedAt });
const sendAuthResponse = (res, statusCode, user) => res.status(statusCode).json({ success: true, data: { token: signAccessToken(user._id), user: serializeUser(user) } });

exports.register = async (req, res, next) => {
  try {
    if (await User.exists({ email: req.body.email })) throw new AppError('An account with this email already exists', 409);
    // Public registration creates staff accounts only; privileged roles require protected administration flows.
    const user = await User.create({ name: req.body.name, email: req.body.email, password: req.body.password, role: 'staff' });
    return sendAuthResponse(res, 201, user);
  } catch (error) { return next(error); }
};

exports.login = async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.body.email }).select('+password');
    if (!user || !(await user.comparePassword(req.body.password))) throw new AppError('Invalid email or password', 401);
    if (!user.isActive) throw new AppError('Authentication is not available for this account', 401);
    return sendAuthResponse(res, 200, user);
  } catch (error) { return next(error); }
};

exports.me = (req, res) => res.status(200).json({ success: true, data: { user: serializeUser(req.user) } });
