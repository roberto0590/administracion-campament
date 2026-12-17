package sv.bancocuscatlan.campamento.security;

import jakarta.servlet.http.HttpServletRequest;
import sv.bancocuscatlan.campamento.model.UserRole;

import java.io.IOException;
import java.nio.file.AccessDeniedException;
import java.util.Arrays;

public final class CampSecurity {

    public static final String CURRENT_USER_ATTR = "campamento.currentUser";

    private CampSecurity() {
    }

    public static AuthenticatedUser getCurrentUser(HttpServletRequest request) {
        Object value = request.getAttribute(CURRENT_USER_ATTR);
        return value instanceof AuthenticatedUser user ? user : null;
    }

    public static AuthenticatedUser requireAuthenticated(HttpServletRequest request) throws AccessDeniedException {
        AuthenticatedUser user = getCurrentUser(request);
        if (user == null) {
            throw new AccessDeniedException("Debe autenticarse para acceder a este recurso");
        }
        return user;
    }

    public static AuthenticatedUser requireAnyRole(HttpServletRequest request, UserRole... allowedRoles) throws IOException {
        AuthenticatedUser user = requireAuthenticated(request);
        boolean authorized = Arrays.stream(allowedRoles).anyMatch(role -> role == user.getRole());
        if (!authorized) {
            throw new AccessDeniedException("No tiene permisos para realizar esta operación");
        }
        return user;
    }
}

