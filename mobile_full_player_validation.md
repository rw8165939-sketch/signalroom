# Mobile Full-Player Validation

The live full-player overlay was opened with an active track and reviewed under the implemented 390px mobile layout rules. The overlay measured 390px wide; the cover was capped at 240px, the now-playing title remained visible, and the queue and transfer sections stayed available through normal vertical scrolling. The scrollable full-player height is expected because it preserves the progress, volume, queue, and download controls without compressing their touch targets.

The browser review confirmed the overlay presented the capped cover, now-playing hierarchy, transport controls, up-next rows, and download transfer control at the mobile width without horizontal clipping. The validation used a live active track and the same narrow-screen rules committed to the application.

An actual 390×812 preview capture of the development review route showed the open overlay with a 240px square cover, a fully readable wrapped now-playing title, compact metadata, transport/progress/volume controls, and visible up-next rows. No title or control clipped horizontally in the captured viewport.
