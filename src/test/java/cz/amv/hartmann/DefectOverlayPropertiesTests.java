package cz.amv.hartmann;

import cz.amv.hartmann.config.DefectOverlayProperties;
import cz.amv.hartmann.config.DefectOverlayProperties.Anchor;
import cz.amv.hartmann.config.DefectOverlayProperties.Units;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class DefectOverlayPropertiesTests {

    @Test
    void unconfiguredStationsUsePixelCentreWithoutMirroring() {
        var stations = new DefectOverlayProperties().resolvedStations();

        assertThat(stations).containsOnlyKeys(1, 2, 3);
        stations.values().forEach(station -> {
            assertThat(station.getUnits()).isEqualTo(Units.PIXELS);
            assertThat(station.getAnchor()).isEqualTo(Anchor.CENTER);
            assertThat(station.isMirrorX()).isFalse();
            assertThat(station.isMirrorY()).isFalse();
        });
    }

    @Test
    void eachStationCanBeConfiguredIndependently() {
        var source = new MapConfigurationPropertySource(Map.of(
                "hartmann.defect-overlay.stations.2.units", "RATIO",
                "hartmann.defect-overlay.stations.2.anchor", "TOP_LEFT",
                "hartmann.defect-overlay.stations.3.mirror-x", "true"));

        var stations = new Binder(source)
                .bind("hartmann.defect-overlay", DefectOverlayProperties.class)
                .get()
                .resolvedStations();

        assertThat(stations.get(1).getUnits()).isEqualTo(Units.PIXELS);
        assertThat(stations.get(2).getUnits()).isEqualTo(Units.RATIO);
        assertThat(stations.get(2).getAnchor()).isEqualTo(Anchor.TOP_LEFT);
        assertThat(stations.get(2).isMirrorX()).isFalse();
        assertThat(stations.get(3).isMirrorX()).isTrue();
        assertThat(stations.get(3).getAnchor()).isEqualTo(Anchor.CENTER);
    }
}
