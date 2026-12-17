package sv.bancocuscatlan.campamento.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import sv.bancocuscatlan.campamento.dto.AuthResponse;
import sv.bancocuscatlan.campamento.dto.LoginRequest;
import sv.bancocuscatlan.campamento.dto.RegisterUserRequest;
import sv.bancocuscatlan.campamento.security.AuthenticatedUser;
import sv.bancocuscatlan.campamento.security.CampSecurity;
import sv.bancocuscatlan.campamento.service.AuthService;

@RestController
@RequestMapping("/v1/campamento/auth")
@RequiredArgsConstructor
@Tag(name = "Auth", description = "Registro y autenticación JWT")
public class CampAuthController {

    private final AuthService authService;

    @PostMapping("/register")
    @Operation(summary = "Registrar usuario")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterUserRequest request,
                                                 HttpServletRequest httpRequest) {
        // Si hay un usuario autenticado, registramos su username como creador
        AuthenticatedUser actor = CampSecurity.getCurrentUser(httpRequest);
        String registeredBy = actor != null ? actor.getUsername() : "sistema";
        return ResponseEntity.ok(authService.register(request, registeredBy));
    }

    @PostMapping("/login")
    @Operation(summary = "Iniciar sesión")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }
}
