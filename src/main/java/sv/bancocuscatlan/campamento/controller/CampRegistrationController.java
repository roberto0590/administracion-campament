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
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sv.bancocuscatlan.campamento.dto.CampRegistrationRequest;
import sv.bancocuscatlan.campamento.dto.RegistrationStatusUpdateRequest;
import sv.bancocuscatlan.campamento.model.CampRegistration;
import sv.bancocuscatlan.campamento.model.UserRole;
import sv.bancocuscatlan.campamento.security.AuthenticatedUser;
import sv.bancocuscatlan.campamento.security.CampSecurity;
import sv.bancocuscatlan.campamento.service.CampRegistrationService;

import java.util.List;

@RestController
@RequiredArgsConstructor
@Tag(name = "Inscripciones", description = "Control de inscripciones de participantes")
public class CampRegistrationController {

    private final CampRegistrationService campRegistrationService;

    @GetMapping("/v1/campamento/registrations")
    @Operation(summary = "Listar inscripciones")
    public ResponseEntity<List<CampRegistration>> list(HttpServletRequest request) throws Exception {
        CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.REGISTRAR, UserRole.TREASURER, UserRole.VIEWER);
        return ResponseEntity.ok(campRegistrationService.listAll());
    }

    @GetMapping("/v1/campamento/registrations/{registrationId}")
    @Operation(summary = "Obtener inscripción por id")
    public ResponseEntity<CampRegistration> get(@PathVariable String registrationId, HttpServletRequest request) throws Exception {
        CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.REGISTRAR, UserRole.TREASURER, UserRole.VIEWER);
        return ResponseEntity.ok(campRegistrationService.getById(registrationId));
    }

    @PostMapping("/v1/campamento/registrations")
    @Operation(summary = "Crear inscripción interna")
    public ResponseEntity<CampRegistration> create(@Valid @RequestBody CampRegistrationRequest body, HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.REGISTRAR, UserRole.VIEWER);
        return ResponseEntity.ok(campRegistrationService.create(body, user.getUsername()));
    }

    @PutMapping("/v1/campamento/registrations/{registrationId}")
    @Operation(summary = "Actualizar inscripción")
    public ResponseEntity<CampRegistration> update(@PathVariable String registrationId,
                                                   @Valid @RequestBody CampRegistrationRequest body,
                                                   HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.REGISTRAR, UserRole.VIEWER);
        return ResponseEntity.ok(campRegistrationService.update(registrationId, body, user.getUsername()));
    }

    @PutMapping("/v1/campamento/registrations/{registrationId}/status")
    @Operation(summary = "Actualizar estado de inscripción")
    public ResponseEntity<CampRegistration> updateStatus(@PathVariable String registrationId,
                                                         @Valid @RequestBody RegistrationStatusUpdateRequest body,
                                                         HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.REGISTRAR, UserRole.VIEWER);
        return ResponseEntity.ok(campRegistrationService.updateStatus(registrationId, body, user.getUsername()));
    }

    @DeleteMapping("/v1/campamento/registrations/{registrationId}")
    @Operation(summary = "Eliminar inscripción")
    public ResponseEntity<Void> delete(@PathVariable String registrationId, HttpServletRequest request) throws Exception {
        CampSecurity.requireAnyRole(request, UserRole.ADMIN);
        campRegistrationService.delete(registrationId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/v1/campamento/public/inscripciones")
    @Operation(summary = "Registro público de participante (sin autenticación)")
    public ResponseEntity<CampRegistration> createPublic(@Valid @RequestBody CampRegistrationRequest body) {
        return ResponseEntity.ok(campRegistrationService.createPublic(body));
    }
}

