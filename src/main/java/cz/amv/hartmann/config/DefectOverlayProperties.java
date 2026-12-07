package cz.amv.hartmann.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Describes how camera defect coordinates of each station map onto the stored station image.
 * Only read by the frontend overlay; it never changes stored camera data.
 */
@Component
@ConfigurationProperties(prefix = "hartmann.defect-overlay")
@Getter
@Setter
public class DefectOverlayProperties {

    public static final int STATION_COUNT = 3;

    private Map<Integer, StationOverlay> stations = new LinkedHashMap<>();

    /** Configuration of all stations; stations that are not configured use the defaults. */
    public Map<Integer, StationOverlay> resolvedStations() {
        Map<Integer, StationOverlay> resolved = new LinkedHashMap<>();
        for (int station = 1; station <= STATION_COUNT; station++) {
            StationOverlay configured = stations.get(station);
            resolved.put(station, configured != null ? configured : new StationOverlay());
        }
        return resolved;
    }

    public enum Units {
        /** Coordinates and sizes are pixels of the stored image. */
        PIXELS,
        /** Coordinates and sizes are fractions (0..1) of the stored image width/height. */
        RATIO
    }

    public enum Anchor {
        /** position_x/position_y is the centre of the defect. */
        CENTER,
        /** position_x/position_y is the top-left corner of the defect. */
        TOP_LEFT
    }

    @Getter
    @Setter
    public static class StationOverlay {
        private Units units = Units.PIXELS;
        private Anchor anchor = Anchor.CENTER;
        private boolean mirrorX = false;
        private boolean mirrorY = false;
    }
}
