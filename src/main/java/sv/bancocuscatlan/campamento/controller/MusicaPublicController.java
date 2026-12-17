package sv.bancocuscatlan.campamento.controller;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.util.regex.Pattern;

/**
 * Sección pública para músicos (sin autenticación).
 * Sirve el manifiesto de audios y los archivos de audio (original y pistas separadas)
 * desde el directorio configurado en {@code musica.media-dir}.
 * Spring atiende automáticamente las peticiones HTTP Range al devolver un {@link Resource},
 * lo que permite adelantar/retroceder en el reproductor.
 */
@RestController
@RequestMapping("/v1/campamento/public/musica")
public class MusicaPublicController {

    private static final Pattern NOMBRE_SEGURO = Pattern.compile("^[a-z0-9][a-z0-9-]{0,80}$");
    private static final Pattern ARCHIVO_SEGURO = Pattern.compile("^[a-z0-9_-]{1,40}\\.(mp3|m4a|ogg|wav|flac)$");
    private static final Pattern HOJA_SEGURA = Pattern.compile("^[a-z0-9_-]{1,40}\\.(pdf|jpg|jpeg|png)$");

    private final Path mediaDir;

    public MusicaPublicController(@Value("${musica.media-dir:musica-media}") String mediaDir) {
        this.mediaDir = Paths.get(mediaDir).toAbsolutePath().normalize();
    }

    @GetMapping(value = "/manifest", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Resource> manifest() {
        Path manifest = mediaDir.resolve("manifest.json");
        if (!Files.isRegularFile(manifest)) {
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new org.springframework.core.io.ByteArrayResource("{\"canciones\":{}}".getBytes()));
        }
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache())
                .contentType(MediaType.APPLICATION_JSON)
                .body(new FileSystemResource(manifest));
    }

    @GetMapping("/media/{cancion}/{archivo:.+}")
    public ResponseEntity<Resource> original(@PathVariable String cancion, @PathVariable String archivo,
                                             @RequestParam(required = false) String nombre,
                                             @RequestParam(defaultValue = "false") boolean descargar) {
        return servir(cancion, null, archivo, nombre, descargar);
    }

    @GetMapping("/media/{cancion}/stems/{archivo:.+}")
    public ResponseEntity<Resource> pista(@PathVariable String cancion, @PathVariable String archivo,
                                          @RequestParam(required = false) String nombre,
                                          @RequestParam(defaultValue = "false") boolean descargar) {
        return servir(cancion, "stems", archivo, nombre, descargar);
    }

    /** Hoja de acordes en el formato original del documento, transpuesta a una tonalidad. */
    @GetMapping("/media/{cancion}/acordes/{archivo:.+}")
    public ResponseEntity<Resource> hojaAcordes(@PathVariable String cancion, @PathVariable String archivo,
                                                @RequestParam(required = false) String nombre,
                                                @RequestParam(defaultValue = "false") boolean descargar) {
        if (!HOJA_SEGURA.matcher(archivo).matches()) {
            return ResponseEntity.badRequest().build();
        }
        return servir(cancion, "acordes", archivo, nombre, descargar);
    }

    /**
     * Content-Disposition explícito con el nombre y la extensión reales; si no se envía,
     * Spring agrega "inline;filename=f.txt" (protección RFD) y el navegador guarda un .txt.
     */
    private static ContentDisposition disposicion(String cancion, String archivo, String nombre, boolean descargar) {
        String ext = archivo.substring(archivo.lastIndexOf('.'));
        String base = nombre == null ? "" : nombre.replaceAll("[\\\\/:*?\"<>|\\r\\n\\t]", "").trim();
        if (base.toLowerCase().endsWith(ext)) base = base.substring(0, base.length() - ext.length()).trim();
        if (base.isEmpty()) base = cancion + "-" + archivo.substring(0, archivo.lastIndexOf('.'));
        if (base.length() > 120) base = base.substring(0, 120);
        return (descargar ? ContentDisposition.attachment() : ContentDisposition.inline())
                .filename(base + ext, StandardCharsets.UTF_8).build();
    }

    private ResponseEntity<Resource> servir(String cancion, String subdir, String archivo, String nombre, boolean descargar) {
        boolean archivoValido = ARCHIVO_SEGURO.matcher(archivo).matches()
                || ("acordes".equals(subdir) && HOJA_SEGURA.matcher(archivo).matches());
        if (!NOMBRE_SEGURO.matcher(cancion).matches() || !archivoValido) {
            return ResponseEntity.badRequest().build();
        }
        Path base = mediaDir.resolve(cancion);
        if (subdir != null) base = base.resolve(subdir);
        Path ruta = base.resolve(archivo).normalize();
        if (!ruta.startsWith(mediaDir) || !Files.isRegularFile(ruta)) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic())
                .contentType(tipo(archivo))
                .header(HttpHeaders.CONTENT_DISPOSITION, disposicion(cancion, archivo, nombre, descargar).toString())
                .body(new FileSystemResource(ruta));
    }

    private static MediaType tipo(String archivo) {
        String ext = archivo.substring(archivo.lastIndexOf('.') + 1);
        return switch (ext) {
            case "mp3" -> MediaType.parseMediaType("audio/mpeg");
            case "m4a" -> MediaType.parseMediaType("audio/mp4");
            case "ogg" -> MediaType.parseMediaType("audio/ogg");
            case "wav" -> MediaType.parseMediaType("audio/wav");
            case "flac" -> MediaType.parseMediaType("audio/flac");
            case "pdf" -> MediaType.APPLICATION_PDF;
            case "jpg", "jpeg" -> MediaType.IMAGE_JPEG;
            case "png" -> MediaType.IMAGE_PNG;
            default -> MediaType.APPLICATION_OCTET_STREAM;
        };
    }
}

