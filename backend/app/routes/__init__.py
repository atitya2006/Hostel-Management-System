"""All addresses of the server. Each file has one Blueprint called bp."""


def register_routes(app):
    from . import admin, attendance, auth, complaints, fees, frontend, gatepass, mess, notices, office, rooms, staff, student, warden

    for module in (auth, admin, warden, student, staff, rooms, attendance, mess, fees, gatepass, complaints, notices, office, frontend):
        app.register_blueprint(module.bp)
