package sv.bancocuscatlan.campamento.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import sv.bancocuscatlan.campamento.model.ChurchOption;
import sv.bancocuscatlan.campamento.model.DiscoverySource;
import sv.bancocuscatlan.campamento.model.Gender;
import sv.bancocuscatlan.campamento.model.TShirtSize;
import sv.bancocuscatlan.campamento.service.CommissionService;

import java.util.Map;

@RestController
@RequestMapping("/v1/campamento/catalogs")
@Tag(name = "Catálogos", description = "Catálogos para formularios")
public class CampCatalogController {

    @GetMapping
    @Operation(summary = "Obtener catálogos del módulo campamento")
    public ResponseEntity<Map<String, Object>> catalogs() {
        return ResponseEntity.ok(Map.of(
                "churches", ChurchOption.values(),
                "discoverySources", DiscoverySource.values(),
                "genders", Gender.values(),
                "tshirtSizes", TShirtSize.values(),
                "defaultCommissions", CommissionService.DEFAULT_COMMISSIONS
        ));
    }
}

