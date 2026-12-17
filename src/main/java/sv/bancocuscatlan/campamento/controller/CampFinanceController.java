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
import sv.bancocuscatlan.campamento.dto.FinanceMovementRequest;
import sv.bancocuscatlan.campamento.model.FinanceMovement;
import sv.bancocuscatlan.campamento.model.UserRole;
import sv.bancocuscatlan.campamento.security.AuthenticatedUser;
import sv.bancocuscatlan.campamento.security.CampSecurity;
import sv.bancocuscatlan.campamento.service.FinanceMovementService;

import java.util.List;

@RestController
@RequestMapping("/v1/campamento/finance")
@RequiredArgsConstructor
@Tag(name = "Finanzas", description = "Control de ingresos y egresos")
public class CampFinanceController {

    private final FinanceMovementService financeMovementService;

    @GetMapping
    @Operation(summary = "Listar movimientos financieros")
    public ResponseEntity<List<FinanceMovement>> list(HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(financeMovementService.listAll());
    }

    @GetMapping("/{movementId}")
    @Operation(summary = "Obtener movimiento por id")
    public ResponseEntity<FinanceMovement> get(@PathVariable String movementId, HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(financeMovementService.getById(movementId));
    }

    @PostMapping
    @Operation(summary = "Registrar ingreso o egreso")
    public ResponseEntity<FinanceMovement> create(@Valid @RequestBody FinanceMovementRequest body, HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.TREASURER, UserRole.VIEWER);
        return ResponseEntity.ok(financeMovementService.create(body, user.getUserId(), user.getUsername()));
    }

    @PutMapping("/{movementId}")
    @Operation(summary = "Actualizar movimiento financiero")
    public ResponseEntity<FinanceMovement> update(@PathVariable String movementId,
                                                  @Valid @RequestBody FinanceMovementRequest body,
                                                  HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.TREASURER);
        return ResponseEntity.ok(financeMovementService.update(movementId, body, user.getUsername()));
    }

    @DeleteMapping("/{movementId}")
    @Operation(summary = "Eliminar movimiento financiero")
    public ResponseEntity<Void> delete(@PathVariable String movementId, HttpServletRequest request) throws Exception {
        CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.TREASURER);
        financeMovementService.delete(movementId);
        return ResponseEntity.noContent().build();
    }
}

