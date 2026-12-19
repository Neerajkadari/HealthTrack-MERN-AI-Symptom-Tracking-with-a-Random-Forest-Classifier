/**
 * routes/admin.js
 * -----------------------------------------------------------------------------
 * Purpose: the administrator's side of the app, and the audit trail.
 *
 * An admin does not touch clinical data. The job is accounts and accountability:
 *
 *   GET   /api/admin/overview                     counts, recent activity
 *   GET   /api/admin/accounts?role&q&page         one role's accounts, searchable
 *   POST  /api/admin/accounts                     create a doctor or an admin
 *   PATCH /api/admin/accounts/:role/:id           rename, switch on/off
 *   POST  /api/admin/accounts/:role/:id/role      move staff between doctor and admin
 *   GET   /api/admin/audit?actorRole&action&page  the audit log, newest first
 *
 * Two rules protect the system from its own administrators: nobody can switch
 * their own account off or demote themselves, and the last active admin can never
 * be removed. Without those, one click could leave a deployment with no one able
 * to administer it.
 *
 * Reading a patient's symptom history is a clinical act, so it stays with doctors.
 * That boundary is the point of having a third role at all, and it is written down
 * in docs/ARCHITECTURE.md.
 */

const express = require('express');
const bcrypt = require('bcryptjs');

const User = require('../models/User');
const SymptomLog = require('../models/SymptomLog');
const Assessment = require('../models/Assessment');
const AuditLog = require('../models/AuditLog');
const { authenticate, requireRole } = require('../middleware/auth');
const { asyncHandler } = require('../lib/asyncHandler');
const { badRequest, notFound, conflict } = require('../lib/errors');
const audit = require('../services/audit');
const v = require('../lib/validate');

const router = express.Router();

// Authentication first, then the role check. Anything below this line can assume
// req.user exists and is an admin.
router.use(authenticate, requireRole('admin'));

// The two roles an admin may create or convert between. Patients only ever arrive
// through registration, and an admin account is never turned into a patient.
const STAFF_ROLES = ['doctor', 'admin'];
const ALL_ROLES = ['patient', 'doctor', 'admin'];

/** How many active admins exist, used to protect the last one. */
function activeAdminCount() {
  return User.countDocuments({ role: 'admin', isActive: true });
}

/** Turn a user document into the account row the admin page renders. */
function accountOut(user) {
  return {
    id: user._id.toString(),
    role: user.role,
    fullName: user.fullName,
    email: user.email,
    patientCode: user.patientCode || null,
    isActive: user.isActive,
    isDemo: user.isDemo,
    createdAt: user.createdAt.toISOString(),
  };
}

/**
 * GET /api/admin/overview
 * Counts for every role, the recent activity feed, and the account tables the
 * dashboard shows. No symptom text: an admin manages access, not care.
 */
router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    // The independent counts run together rather than one after another.
    const [patients, doctors, admins, entries, assessments, auditEvents] = await Promise.all([
      User.find({ role: 'patient' }).sort({ createdAt: 1 }),
      User.find({ role: 'doctor' }).sort({ createdAt: 1 }),
      User.find({ role: 'admin' }).sort({ createdAt: 1 }),
      SymptomLog.countDocuments({}),
      Assessment.countDocuments({}),
      AuditLog.countDocuments({}),
    ]);

    // One aggregation gives every patient's entry count and last activity, which
    // avoids a query per patient on the dashboard.
    const perPatient = await SymptomLog.aggregate([
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$patient',
          totalEntries: { $sum: 1 },
          lastEntryAt: { $first: '$createdAt' },
        },
      },
    ]);
    const statsById = new Map(perPatient.map((row) => [row._id.toString(), row]));

    const patientRows = patients.map((patient) => {
      const stat = statsById.get(patient._id.toString());
      return {
        ...accountOut(patient),
        totalEntries: stat?.totalEntries || 0,
        lastEntryAt: stat?.lastEntryAt ? stat.lastEntryAt.toISOString() : null,
      };
    });

    // The newest audit rows, so the dashboard shows what has been happening.
    const recent = await AuditLog.find({}).sort({ createdAt: -1 }).limit(8);
    const names = await audit.namesFor(recent);

    res.json({
      totals: {
        patients: patients.length,
        activePatients: patients.filter((patient) => patient.isActive).length,
        inactivePatients: patients.filter((patient) => !patient.isActive).length,
        doctors: doctors.length,
        activeDoctors: doctors.filter((doctor) => doctor.isActive).length,
        admins: admins.length,
        activeAdmins: admins.filter((admin) => admin.isActive).length,
        entries,
        assessments,
        auditEvents,
      },
      patients: patientRows,
      doctors: doctors.map(accountOut),
      admins: admins.map(accountOut),
      recentActivity: recent.map((row) => row.toPublic(names.get(row.actorId ? row.actorId.toString() : ''))),
    });
  })
);

/**
 * GET /api/admin/accounts
 * One role's accounts, newest first, with a search box and paging.
 *
 * Query: role=patient|doctor|admin, q, page, pageSize
 */
router.get(
  '/accounts',
  asyncHandler(async (req, res) => {
    const role = ALL_ROLES.includes(req.query.role) ? req.query.role : 'patient';
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const page = Math.max(Number(req.query.page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 10, 1), 50);

    // Search is escaped so a typed ".*" cannot become a wildcard query.
    const filter = { role };
    if (search) {
      const pattern = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ fullName: pattern }, { email: pattern }, { patientCode: pattern }];
    }

    const [total, rows] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    ]);

    res.json({
      items: rows.map(accountOut),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
    });
  })
);

/**
 * POST /api/admin/accounts
 * Create a doctor or an admin. Body: { role, fullName, email, password }.
 */
router.post(
  '/accounts',
  asyncHandler(async (req, res) => {
    const body = req.body || {};

    const role = v.oneOf(body.role, 'role', STAFF_ROLES, 'Role');
    const fullName = v.requiredString(body.fullName, 'fullName', { min: 2, max: 120, label: 'Full name' });
    const email = v.requiredEmail(body.email);
    const password = v.requiredPassword(body.password);

    if (await User.exists({ email })) {
      throw conflict('An account with this email already exists.', { email: 'Already registered.' });
    }

    const created = await User.create({
      role,
      fullName,
      email,
      passwordHash: await bcrypt.hash(password, 12),
    });

    await audit.record({
      actor: req.user,
      actorRole: 'admin',
      action: `admin.create_${role}`,
      targetType: role,
      targetId: created._id.toString(),
      detail: email,
    });

    res.status(201).json({ message: `${role === 'admin' ? 'Admin' : 'Doctor'} account created.`, user: created.toPublic() });
  })
);

/**
 * PATCH /api/admin/accounts/:role/:id
 * Rename an account, switch it on or off, or both.
 * Body: { fullName?, isActive? }
 */
router.patch(
  '/accounts/:role/:id',
  asyncHandler(async (req, res) => {
    const { role, id } = req.params;
    if (!ALL_ROLES.includes(role)) throw notFound('Unknown account type.');

    const target = await User.findOne({ _id: id, role });
    if (!target) throw notFound('Account not found.');

    const body = req.body || {};
    const changes = {};

    if (body.fullName !== undefined) {
      changes.fullName = v.requiredString(body.fullName, 'fullName', { min: 2, max: 120, label: 'Full name' });
    }
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== 'boolean') {
        throw badRequest('isActive must be true or false.', { isActive: 'Send true or false.' });
      }
      // The two lock-out rules: not yourself, and never the last active admin.
      if (body.isActive === false && role === 'admin' && (target._id.equals(req.user._id) || (await activeAdminCount()) <= 1)) {
        throw badRequest('You cannot deactivate your own account or the last active administrator.', {
          isActive: 'Ask another admin, or use the database.',
        });
      }
      changes.isActive = body.isActive;
    }

    if (Object.keys(changes).length === 0) {
      throw badRequest('Nothing to update. Send fullName, isActive, or both.');
    }

    Object.assign(target, changes);
    await target.save();

    // The action name records what actually changed, so the log reads clearly.
    const action = changes.isActive === undefined
      ? `admin.update_${role}`
      : `admin.${changes.isActive ? 'activate' : 'deactivate'}_${role}`;

    await audit.record({
      actor: req.user,
      actorRole: 'admin',
      action,
      targetType: role,
      targetId: target.patientCode || target._id.toString(),
      detail: Object.keys(changes).sort().join(', '),
    });

    res.json({ message: 'Account updated.', user: target.toPublic() });
  })
);

/**
 * POST /api/admin/accounts/:role/:id/role
 * Move a staff account between doctor and admin. Patient accounts stay patients.
 * Body: { newRole: "doctor" | "admin" }
 */
router.post(
  '/accounts/:role/:id/role',
  asyncHandler(async (req, res) => {
    const { role, id } = req.params;
    if (!STAFF_ROLES.includes(role)) {
      throw badRequest('Only doctor and admin accounts can change role. Patient accounts stay patients.');
    }
    const newRole = v.oneOf(req.body?.newRole, 'newRole', STAFF_ROLES, 'New role');

    const target = await User.findOne({ _id: id, role });
    if (!target) throw notFound('Account not found.');
    if (newRole === role) {
      return res.json({ message: 'Role unchanged.', user: target.toPublic() });
    }

    // Demoting yourself, or the last admin, would leave nobody in charge.
    if (role === 'admin' && (target._id.equals(req.user._id) || (await activeAdminCount()) <= 1)) {
      throw badRequest('You cannot remove your own admin role or the last active administrator.');
    }

    target.role = newRole;
    await target.save();

    await audit.record({
      actor: req.user,
      actorRole: 'admin',
      action: 'admin.change_role',
      targetType: newRole,
      targetId: target._id.toString(),
      detail: `${role} -> ${newRole}`,
    });

    res.json({ message: `Account is now a ${newRole}.`, user: target.toPublic() });
  })
);

/**
 * GET /api/admin/audit
 * The audit log, newest first. Query: actorRole, action (prefix), page, pageSize.
 */
router.get(
  '/audit',
  asyncHandler(async (req, res) => {
    const actorRole = ['patient', 'doctor', 'admin', 'anonymous'].includes(req.query.actorRole) ? req.query.actorRole : null;
    // `action` is a prefix, or a comma-separated list of prefixes. The list is what
    // lets the audit page offer the original's grouped filter (Patient account
    // covers two different action names, for example).
    const actionParam = typeof req.query.action === 'string' ? req.query.action.trim() : '';
    const actionPrefixes = actionParam
      .split(',')
      .map((prefix) => prefix.trim())
      .filter(Boolean)
      .slice(0, 10);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 20, 1), 100);

    const filter = {};
    if (actorRole) filter.actorRole = actorRole;
    if (actionPrefixes.length === 1) {
      filter.action = new RegExp('^' + actionPrefixes[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    } else if (actionPrefixes.length > 1) {
      filter.$or = actionPrefixes.map((prefix) => ({
        action: new RegExp('^' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
      }));
    }

    const [total, rows] = await Promise.all([
      AuditLog.countDocuments(filter),
      AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    ]);
    const names = await audit.namesFor(rows);

    res.json({
      items: rows.map((row) => row.toPublic(names.get(row.actorId ? row.actorId.toString() : ''))),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
    });
  })
);

module.exports = router;
