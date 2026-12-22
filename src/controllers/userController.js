const User = require('../models/User');
const AppError = require('../utils/AppError');
const { escapeRegex, getPagination, getActiveFilter, paginationResponse } = require('../utils/query');

const serializeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt
});

exports.create = async (req, res, next) => {
  try {
    if (await User.exists({ email: req.body.email })) {
      throw new AppError('An account with this email already exists', 409);
    }
    const user = await User.create({
      name: req.body.name,
      email: req.body.email,
      password: req.body.password,
      role: req.body.role || 'staff'
    });
    return res.status(201).json({ success: true, data: { user: serializeUser(user) } });
  } catch (error) {
    return next(error);
  }
};

exports.list = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const filter = { ...getActiveFilter(req.query.isActive) };
    if (req.query.role) {
      if (!['admin', 'manager', 'staff'].includes(req.query.role)) {
        throw new AppError('Role must be admin, manager, or staff', 400);
      }
      filter.role = req.query.role;
    }
    if (req.query.search) {
      const search = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$or = [{ name: search }, { email: search }];
    }
    const [items, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter)
    ]);
    return res.json({
      success: true,
      data: { users: paginationResponse(items.map(serializeUser), total, page, limit) }
    });
  } catch (error) {
    return next(error);
  }
};

exports.update = async (req, res, next) => {
  try {
    if (req.body.role === undefined && req.body.isActive === undefined) {
      throw new AppError('At least one of role or isActive must be provided', 400);
    }
    if (req.params.id === req.user.id && req.body.isActive === false) {
      throw new AppError('Administrators cannot deactivate their own account', 400);
    }
    const updates = {};
    if (req.body.role !== undefined) updates.role = req.body.role;
    if (req.body.isActive !== undefined) updates.isActive = req.body.isActive;

    const user = await User.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
    if (!user) throw new AppError('User not found', 404);
    return res.json({ success: true, data: { user: serializeUser(user) } });
  } catch (error) {
    return next(error);
  }
};
