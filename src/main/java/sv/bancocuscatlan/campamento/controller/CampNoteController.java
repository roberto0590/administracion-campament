package sv.bancocuscatlan.campamento.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import sv.bancocuscatlan.campamento.dto.CampNoteRequest;
import sv.bancocuscatlan.campamento.model.CampNote;
import sv.bancocuscatlan.campamento.security.AuthenticatedUser;
import sv.bancocuscatlan.campamento.security.CampSecurity;
import sv.bancocuscatlan.campamento.service.CampNoteService;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/v1/campamento/notes")
@RequiredArgsConstructor
@Tag(name = "Notas", description = "Notas y recordatorios por reunión programada")
public class CampNoteController {

    private final CampNoteService campNoteService;

    @GetMapping
    @Operation(summary = "Listar todas las notas (ordenadas por fecha de reunión)")
    public ResponseEntity<List<CampNote>> listAll(HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(campNoteService.listAll());
    }

    @GetMapping("/by-meeting")
    @Operation(summary = "Listar notas por fecha de reunión")
    public ResponseEntity<List<CampNote>> listByMeeting(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(campNoteService.listByMeetingDate(date));
    }

    @GetMapping("/{noteId}")
    @Operation(summary = "Obtener nota por id")
    public ResponseEntity<CampNote> getById(@PathVariable String noteId,
                                            HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(campNoteService.getById(noteId));
    }

    @PostMapping
    @Operation(summary = "Crear nota")
    public ResponseEntity<CampNote> create(@Valid @RequestBody CampNoteRequest body,
                                           HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(campNoteService.create(body, user.getUsername()));
    }

    @PutMapping("/{noteId}")
    @Operation(summary = "Actualizar nota")
    public ResponseEntity<CampNote> update(@PathVariable String noteId,
                                           @Valid @RequestBody CampNoteRequest body,
                                           HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(campNoteService.update(noteId, body, user.getUsername()));
    }

    @DeleteMapping("/{noteId}")
    @Operation(summary = "Eliminar nota")
    public ResponseEntity<Void> delete(@PathVariable String noteId,
                                       HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        campNoteService.delete(noteId);
        return ResponseEntity.noContent().build();
    }
}

