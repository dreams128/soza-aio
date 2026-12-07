const mongoose = require('mongoose');

const autoroleSchema = new mongoose.Schema({
    serverId: {
        type: String,
        required: true,
        unique: true
    },
    // Old single-role field. Still read so existing settings keep working; removed the next time the list is saved.
    roleId: {
        type: String
    },
    // Roles given to every new member
    roleIds: {
        type: [String],
        default: []
    },
    status: {
        type: Boolean,
        default: true
    },
    ownerId: {
        type: String,
        required: true
    }
}, {
    timestamps: true
});

/** All auto-role IDs for this server (new list, or the old single role). */
autoroleSchema.methods.allRoleIds = function () {
    if (this.roleIds && this.roleIds.length) return [...new Set(this.roleIds)];
    return this.roleId ? [this.roleId] : [];
};

module.exports = mongoose.model('Autorole', autoroleSchema);