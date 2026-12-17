package sv.bancocuscatlan.campamento.model;

public enum UserRole {
    ADMIN,
    TREASURER,
    REGISTRAR,
    /** Puede ver todas las secciones pero NO puede crear, editar ni eliminar en Usuarios, Comisiones y Finanzas */
    VIEWER
}

