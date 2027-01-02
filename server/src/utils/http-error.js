// Erreur destinée au client : status HTTP + message affichable
class HttpError extends Error {
    constructor(status, message, details = {}) {
        super(message);
        this.status = status;
        this.details = details;
    }
}

module.exports = { HttpError };
