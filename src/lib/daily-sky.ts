import type { Planet, Aspect } from './zodiac-solar';
export function calculateDailySky(planets: any[]): { generalSky: Planet[]; aspects: Aspect[] } {
        const generalSky = planets
            .filter(
                (p: any) =>
                    p.name !== "Ascendant"
            )
            .map((p: any) => ({
                planet: p.name,
                sign: p.sign,
                degree: p.normDegree,
                fullDegree: p.fullDegree,
                retrograde:
                    p.isRetro === "true",
            }));

        // --------------------------------------------------
        // 3. CALCULAR ASPECTOS
        // --------------------------------------------------

        const aspectDefinitions = [
            {
                name: "Conjunction",
                angle: 0,
                orb: 6,
            },
            {
                name: "Opposition",
                angle: 180,
                orb: 6,
            },
            {
                name: "Trine",
                angle: 120,
                orb: 5,
            },
            {
                name: "Square",
                angle: 90,
                orb: 5,
            },
            {
                name: "Sextile",
                angle: 60,
                orb: 4,
            },
        ];

        const aspects: any[] = [];

        for (
            let i = 0;
            i < generalSky.length;
            i++
        ) {
            for (
                let j = i + 1;
                j < generalSky.length;
                j++
            ) {
                const p1 = generalSky[i];
                const p2 = generalSky[j];

                let distance = Math.abs(
                    p1.fullDegree -
                    p2.fullDegree
                );

                if (distance > 180) {
                    distance =
                        360 - distance;
                }

                for (
                    const aspect
                    of aspectDefinitions
                ) {
                    const orb = Math.abs(
                        distance -
                        aspect.angle
                    );

                    if (
                        orb <= aspect.orb
                    ) {
                        aspects.push({
                            planet1:
                                p1.planet,

                            planet2:
                                p2.planet,

                            aspect:
                                aspect.name,

                            // Se conserva internamente.
                            // Sirve para medir importancia.
                            orb: Number(
                                orb.toFixed(2)
                            ),
                        });

                        break;
                    }
                }
            }
        }

        return { generalSky, aspects };
}
