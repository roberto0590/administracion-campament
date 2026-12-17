package sv.bancocuscatlan.campamento.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import sv.bancocuscatlan.campamento.dto.UpdateUserRequest;
import sv.bancocuscatlan.campamento.dto.UserAccountResponse;
import sv.bancocuscatlan.campamento.model.UserRole;
import sv.bancocuscatlan.campamento.security.AuthenticatedUser;
import sv.bancocuscatlan.campamento.security.CampSecurity;
import sv.bancocuscatlan.campamento.service.UserAccountService;

import java.util.List;

@RestController
@RequestMapping("/v1/campamento/users")
@RequiredArgsConstructor
@Tag(name = "Usuarios", description = "Administración de usuarios")
public class CampUserController {

    private final UserAccountService userAccountService;

    @GetMapping
    @Operation(summary = "Listar usuarios")
    public ResponseEntity<List<UserAccountResponse>> list(HttpServletRequest request) throws Exception {
        CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.VIEWER);
        return ResponseEntity.ok(userAccountService.listAll());
    }

    @GetMapping("/{userId}")
    @Operation(summary = "Obtener usuario")
    public ResponseEntity<UserAccountResponse> get(@PathVariable String userId, HttpServletRequest request) throws Exception {
        CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.VIEWER);
        return ResponseEntity.ok(userAccountService.getById(userId));
    }

    @PutMapping("/{userId}")
    @Operation(summary = "Actualizar usuario")
    public ResponseEntity<UserAccountResponse> update(@PathVariable String userId,
                                                      @Valid @RequestBody UpdateUserRequest body,
                                                      HttpServletRequest request) throws Exception {
        AuthenticatedUser actor = CampSecurity.requireAnyRole(request, UserRole.ADMIN);
        return ResponseEntity.ok(userAccountService.update(userId, body, actor.getUsername()));
    }

    @DeleteMapping("/{userId}")
    @Operation(summary = "Eliminar usuario")
    public ResponseEntity<Void> delete(@PathVariable String userId, HttpServletRequest request) throws Exception {
        CampSecurity.requireAnyRole(request, UserRole.ADMIN);
        userAccountService.delete(userId);
        return ResponseEntity.noContent().build();
    }
}

