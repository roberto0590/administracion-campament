package sv.bancocuscatlan.campamento.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import sv.bancocuscatlan.campamento.service.JwtService;

import java.io.IOException;

@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String path = request.getRequestURI();
        String contextPath = request.getContextPath();
        if (contextPath != null && !contextPath.isBlank() && path.startsWith(contextPath)) {
            path = path.substring(contextPath.length());
        }

        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7);
            if (jwtService.isValid(token)) {
                request.setAttribute(CampSecurity.CURRENT_USER_ATTR, jwtService.parseUser(token));
            }
        }

        if (requiresAuthentication(path) && CampSecurity.getCurrentUser(request) == null) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType("application/json");
            response.getWriter().write("{\"status\":401,\"error\":\"Unauthorized\",\"message\":\"Debe autenticarse para acceder al recurso\"}");
            return;
        }
        filterChain.doFilter(request, response);
    }

    private boolean requiresAuthentication(String path) {
        return path != null
                && path.contains("/v1/campamento/")
                && !path.contains("/v1/campamento/auth/")
                && !path.contains("/v1/campamento/public/")
                && !path.contains("/v1/campamento/catalogs");
    }
}

