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
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import sv.bancocuscatlan.campamento.dto.CommissionRequest;
import sv.bancocuscatlan.campamento.dto.CommissionSummaryResponse;
import sv.bancocuscatlan.campamento.model.UserRole;
import sv.bancocuscatlan.campamento.security.AuthenticatedUser;
import sv.bancocuscatlan.campamento.security.CampSecurity;
import sv.bancocuscatlan.campamento.service.CommissionService;

import java.util.List;

@RestController
@RequestMapping("/v1/campamento/commissions")
@RequiredArgsConstructor
@Tag(name = "Comisiones", description = "Gestión de comisiones del campamento")
public class CampCommissionController {

    private final CommissionService commissionService;

    @GetMapping
    @Operation(summary = "Listar comisiones")
    public ResponseEntity<List<CommissionSummaryResponse>> list() {
        return ResponseEntity.ok(commissionService.listAll());
    }

    @GetMapping("/{commissionId}")
    @Operation(summary = "Obtener comisión")
    public ResponseEntity<CommissionSummaryResponse> get(@PathVariable String commissionId) {
        return ResponseEntity.ok(commissionService.getById(commissionId));
    }

    @PostMapping
    @Operation(summary = "Crear comisión")
    public ResponseEntity<CommissionSummaryResponse> create(@Valid @RequestBody CommissionRequest body, HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.TREASURER);
        return ResponseEntity.ok(commissionService.create(body, user.getUsername()));
    }

    @PutMapping("/{commissionId}")
    @Operation(summary = "Actualizar comisión")
    public ResponseEntity<CommissionSummaryResponse> update(@PathVariable String commissionId,
                                                            @Valid @RequestBody CommissionRequest body,
                                                            HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.TREASURER);
        return ResponseEntity.ok(commissionService.update(commissionId, body, user.getUsername()));
    }

    @DeleteMapping("/{commissionId}")
    @Operation(summary = "Eliminar comisión")
    public ResponseEntity<Void> delete(@PathVariable String commissionId, HttpServletRequest request) throws Exception {
        CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.TREASURER);
        commissionService.delete(commissionId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/seed-defaults")
    @Operation(summary = "Crear comisiones base del campamento si no existen")
    public ResponseEntity<List<CommissionSummaryResponse>> seedDefaults(HttpServletRequest request) throws Exception {
        CampSecurity.requireAnyRole(request, UserRole.ADMIN);
        return ResponseEntity.ok(commissionService.seedDefaultsIfMissing());
    }
}

