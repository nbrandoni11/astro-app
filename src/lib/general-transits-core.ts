import {instagramCombinedSchema,instagramGeneralSchema,instagramRepairSchema} from './instagram-output-schema';
import {calculateDailySky} from './daily-sky';
import {combinedPrompt,inspectCombined,mergeCombinedRepair,parseCombinedIndependent} from './zodiac-combined';
import {estimateMiniCost} from './openai-cost';
import { NextResponse } from "next/server";
import OpenAI from "openai";
import { randomUUID } from "node:crypto";

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

// --------------------------------------------------
// TRADUCCIONES
// --------------------------------------------------

const planetTranslations: Record<string, string> = {
    Sun: "Sol",
    Moon: "Luna",
    Mercury: "Mercurio",
    Venus: "Venus",
    Mars: "Marte",
    Jupiter: "Júpiter",
    Saturn: "Saturno",
    Uranus: "Urano",
    Neptune: "Neptuno",
    Pluto: "Plutón",
};

const signTranslations: Record<string, string> = {
    Aries: "Aries",
    Taurus: "Tauro",
    Gemini: "Géminis",
    Cancer: "Cáncer",
    Leo: "Leo",
    Virgo: "Virgo",
    Libra: "Libra",
    Scorpio: "Escorpio",
    Sagittarius: "Sagitario",
    Capricorn: "Capricornio",
    Aquarius: "Acuario",
    Pisces: "Piscis",
};

const aspectTranslations: Record<string, string> = {
    Conjunction: "conjunción",
    Opposition: "oposición",
    Trine: "trígono",
    Square: "cuadratura",
    Sextile: "sextil",
};

// --------------------------------------------------
// ENDPOINT
// --------------------------------------------------

export async function generateGeneralTransits(req: Request, instagram = false) {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
        return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    let supabaseAdmin: typeof import("@/lib/supabase-admin").supabaseAdmin | undefined;
    let claimedDate: string | undefined;
    let claimToken: string | undefined;
    const combinedEnabled=instagram && process.env.ID_ASTRAL_ZODIAC_COMBINED==='true';
    let cached:any;
    let repair:any;
    let failureStage='GENERATION_CLAIM';
    try {
        // Fecha actual de Argentina
        const argentinaDate = new Date().toLocaleDateString(
            "en-CA",
            {
                timeZone:
                    "America/Argentina/Buenos_Aires",
            }
        );

        if (instagram) {
        supabaseAdmin = (await import("@/lib/supabase-admin")).supabaseAdmin;
        const savedDate = new URL(req.url).searchParams.get('savedDate');
        if(savedDate){
            if(!/^\d{4}-\d{2}-\d{2}$/.test(savedDate)||Number.isNaN(Date.parse(savedDate+'T00:00:00Z'))||new Date(savedDate+'T00:00:00Z').toISOString().slice(0,10)!==savedDate)return NextResponse.json({ok:false,error:'Invalid date'},{status:400});
            const {data,error}=await supabaseAdmin.from('instagram_daily_content').select('status,horoscope').eq('content_date',savedDate).single();
            if(error||data?.status!=='ready'||data.horoscope?.date!==savedDate)return NextResponse.json({ok:false,error:'Saved content unavailable'},{status:404});
            return NextResponse.json(data.horoscope);
        }
        const { error: createError } = await supabaseAdmin.from("instagram_daily_content").upsert({ content_date: argentinaDate }, { onConflict: "content_date", ignoreDuplicates: true });
        if (createError) throw createError;
        const dailyQuery = supabaseAdmin.from("instagram_daily_content");
        const { data: existing, error: readError } = await (combinedEnabled ? dailyQuery.select("status,horoscope,model_repair") : dailyQuery.select("status,horoscope")).eq("content_date", argentinaDate).single();
        if (readError || !existing) throw readError ?? Error("Daily row missing");
        if (existing.status === "ready" && existing.horoscope) return NextResponse.json(existing.horoscope);
        repair=(existing as {model_repair?:unknown}).model_repair;
        cached=combinedEnabled ? existing.horoscope?.generation_raw : undefined;
        if(combinedEnabled&&!cached&&['generating','failed'].includes(existing.status))return NextResponse.json({ok:false,error:'Previous generation requires review'},{status:409});
        // One explicitly authorized Preview attempt. Never retry an ambiguous OpenAI call.
        if (process.env.VERCEL_ENV === 'preview' && existing.status !== 'pending') return NextResponse.json({ok:false,error:'La generación de Preview ya fue intentada; requiere revisión.'},{status:409});
        const token = randomUUID();
        const stale = new Date(Date.now() - 15 * 60 * 1000).toISOString();
        let claimQuery = supabaseAdmin.from("instagram_daily_content").update({status:"generating",claim_token:token,claimed_at:new Date().toISOString(),updated_at:new Date().toISOString(),last_error:null}).eq("content_date",argentinaDate);
        claimQuery = process.env.VERCEL_ENV === 'preview' ? claimQuery.eq('status','pending') : claimQuery.or(`status.in.(pending,failed),and(status.eq.generating,claimed_at.lt.${stale})`);
        const { data: claim, error: claimError } = await claimQuery.select("content_date").maybeSingle();
        if (claimError) throw claimError;
        if (!claim) return NextResponse.json({ok:false,error:"Generación en curso; reintentá en unos minutos."},{status:409});
        claimedDate = argentinaDate;
        claimToken = token;

        }

        const [year, month, day] =
            argentinaDate
                .split("-")
                .map(Number);

        // --------------------------------------------------
        // 1. OBTENER POSICIONES PLANETARIAS
        // --------------------------------------------------

        failureStage='ASTROLOGY_FETCH';
        const {generalSky,aspects} = cached ? {generalSky:cached.sky,aspects:cached.aspects} : await (async () => {
        const astroResponse = await fetch(
            "https://json.astrologyapi.com/v1/planets/tropical",
            {
                method: "POST",
                headers: {
                    "x-astrologyapi-key":
                        process.env.ASTROLOGY_API_TOKEN!,
                    "Content-Type":
                        "application/json",
                },
                body: JSON.stringify({
                    day,
                    month,
                    year,
                    hour: 12,
                    min: 0,
                    lat: -34.6037,
                    lon: -58.3816,
                    tzone: -3,
                }),
            }
        );

        const planets =
            await astroResponse.json();

        if (!astroResponse.ok) {
            throw new Error(
                "Error obteniendo datos de AstrologyAPI"
            );
        }

        return calculateDailySky(planets);
        })();

        // --------------------------------------------------
        // 4. CREAR DATOS ASTROLÓGICOS YA FORMATEADOS
        // --------------------------------------------------

        const formattedPositions =
            generalSky.map((planet: any) => {
                const planetName =
                    planetTranslations[
                    planet.planet
                    ] || planet.planet;

                const signName =
                    signTranslations[
                    planet.sign
                    ] || planet.sign;

                const retrogradeText =
                    planet.retrograde
                        ? " retrógrado"
                        : "";

                return `${planetName}${retrogradeText} en ${signName}`;
            });

        // Ordenamos por orbe internamente:
        // los aspectos más exactos aparecen primero.
        const sortedAspects = [
            ...aspects,
        ].sort(
            (a, b) =>
                a.orb - b.orb
        );

        const formattedAspects =
            sortedAspects.map(
                (aspect: any) => {
                    const p1 =
                        generalSky.find(
                            (p: any) =>
                                p.planet ===
                                aspect.planet1
                        );

                    const p2 =
                        generalSky.find(
                            (p: any) =>
                                p.planet ===
                                aspect.planet2
                        );

                    const planet1Name =
                        planetTranslations[
                        aspect.planet1
                        ] ||
                        aspect.planet1;

                    const planet2Name =
                        planetTranslations[
                        aspect.planet2
                        ] ||
                        aspect.planet2;

                    const sign1 =
                        signTranslations[
                        p1.sign
                        ] || p1.sign;

                    const sign2 =
                        signTranslations[
                        p2.sign
                        ] || p2.sign;

                    const retro1 =
                        p1.retrograde
                            ? " retrógrado"
                            : "";

                    const retro2 =
                        p2.retrograde
                            ? " retrógrado"
                            : "";

                    const aspectName =
                        aspectTranslations[
                        aspect.aspect
                        ] ||
                        aspect.aspect;

                    // IMPORTANTE:
                    // El orbe NO se incluye.
                    return (
                        `${planet1Name}${retro1} en ${sign1} ` +
                        `— ${aspectName} con ` +
                        `${planet2Name}${retro2} en ${sign2}`
                    );
                }
            );

        // --------------------------------------------------
        // 5. GENERAR CONTENIDO
        // --------------------------------------------------

        const prompt = `
Sos un astrólogo profesional especializado en astrología occidental tropical y un excelente comunicador.

Generá el contenido astrológico GENERAL correspondiente al ${day}/${month}/${year}.

Este contenido representa el clima astrológico colectivo del día.

NO pertenece a ningún signo particular.

Debe poder aplicarse como lectura colectiva para personas de cualquier signo zodiacal.

Toda la interpretación debe estar fundamentada EXCLUSIVAMENTE en los datos proporcionados.

==================================================
POSICIONES PLANETARIAS
==================================================

${formattedPositions.join("\n")}

==================================================
ASPECTOS DEL DÍA
==================================================

Los siguientes aspectos ya fueron calculados por el sistema.

Están ordenados aproximadamente desde los más exactos hacia los menos exactos.

Cada línea contiene el planeta, SU signo correcto, el aspecto y el segundo planeta con SU signo correcto.

NO reconstruyas ni modifiques esos datos.

${formattedAspects.join("\n")}

==================================================
REGLAS DE PRECISIÓN
==================================================

Estas reglas son obligatorias:

1. No inventes posiciones planetarias.

2. No inventes aspectos.

3. No cambies el signo de ningún planeta.

4. Cuando menciones un aspecto, respetá exactamente la combinación suministrada.

Por ejemplo, si recibís:

Sol en Virgo — conjunción con Mercurio en Leo

podés escribir:

"El Sol en Virgo forma una conjunción con Mercurio en Leo."

No escribas:

"El Sol conjunto a Mercurio en Virgo."

5. No inventes ingresos, cambios de signo, estaciones ni otros eventos.

Una posición indica dónde está un planeta, no necesariamente que haya ingresado allí ese día.

6. No uses casas ni Ascendente.

7. No uses una carta natal individual.

8. No hagas afirmaciones que requieran conocer la carta natal del lector.

9. Solo mencioná retrogradación cuando esté explícitamente indicada en los datos.

10. El orden de ASPECTOS DEL DÍA refleja su exactitud relativa.

Usalo para ayudarte a decidir qué aspectos priorizar.

11. No menciones orbes en ningún contenido destinado al público.

==================================================
NIVEL 1 — TEXTOS PARA LAS IMÁGENES
==================================================

Generá:

- sinopsis
- general
- amor
- trabajo_dinero
- bienestar
- consejo

Estos textos van escritos SOBRE IMÁGENES.

La persona que los lee NO necesita saber astrología.

Primero analizá internamente:

- posiciones;
- aspectos;
- retrogradaciones;
- intensidad relativa de los aspectos;
- naturaleza de los planetas;

y después traducí esa interpretación a lenguaje cotidiano.

==================================================
REGLA FUNDAMENTAL DE LAS PLACAS
==================================================

En:

"sinopsis"
"general"
"amor"
"trabajo_dinero"
"bienestar"
"consejo"

NO menciones:

- planetas;
- signos zodiacales;
- grados;
- retrogradaciones;
- conjunciones;
- oposiciones;
- cuadraturas;
- trígonos;
- sextiles;
- orbes;
- ningún otro tecnicismo astrológico.

La astrología determina el contenido.

Pero NO aparece explícitamente en las placas.

${instagram ? `En el caption sí podés explicar con claridad los datos astrológicos suministrados.

` : `Toda la explicación astrológica queda exclusivamente para "caption".

`}

==================================================
ESTILO DE LAS PLACAS
==================================================

Escribí en español claro, natural y contemporáneo.

Tiene que entenderse inmediatamente.

Priorizá situaciones y sensaciones concretas.

Usá frases relativamente cortas.

Una idea principal por oración.

Evitá:

- lenguaje rebuscado;
- exceso de poesía;
- abstracciones innecesarias;
- frases vacías;
- fatalismo;
- predicciones deterministas.

Hablá de tendencias y posibilidades.

No escribas como si conocieras personalmente al lector.

==================================================
SINOPSIS
==================================================

Una frase clara, potente y fácil de recordar.

Máximo 30 palabras.

==================================================
GENERAL
==================================================

Entre 80 y 110 palabras.

Explicá de forma sencilla:

- qué tipo de día es;
- dónde puede aparecer tensión;
- qué puede favorecerlo;
- qué conviene tener presente.

==================================================
AMOR
==================================================

Entre 55 y 75 palabras.

Hablá de:

- vínculos;
- emociones;
- acercamientos;
- conversaciones;
- expectativas;
- distancias;
- límites;

según corresponda al cielo real del día.

==================================================
TRABAJO_DINERO
==================================================

Entre 55 y 75 palabras.

Traducí el clima del día a:

- trabajo;
- proyectos;
- decisiones;
- organización;
- negociaciones;
- acuerdos;
- dinero;

cuando esté razonablemente justificado.

==================================================
BIENESTAR
==================================================

Entre 55 y 75 palabras.

Hablá de:

- ritmo;
- energía;
- estado emocional;
- descanso;
- movimiento;
- regulación;
- sobrecarga;
- necesidad de bajar el ritmo;

según corresponda.

No hagas diagnósticos médicos.

==================================================
CONSEJO
==================================================

Una sola frase.

Concreta, humana y memorable.

Máximo 20 palabras.

==================================================
NIVEL 2 — CAPTION
==================================================

Generá además "caption".

${instagram ? `Para este caption usá español latinoamericano internacional, con tuteo natural y sin localismos; no cambies el texto de las placas por estas pautas. Tono cercano, emocional, empático, elegante, reflexivo y cálido, con conocimiento astrológico; buscá que la persona se sienta identificada, comprendida y acompañada, sin afirmar conocer sus emociones. Nunca académico, paternalista, comercial ni espiritualmente exagerado. La persona lectora es protagonista, no la marca ni los planetas.
Priorizá 40 a 70 palabras, ampliables cuando el contenido lo justifique; no es un límite rígido.
Comenzá con una situación cotidiana, emoción, pregunta o reflexión concreta y emocionalmente reconocible, sin asumir cómo se siente o vive quien lee. Usá párrafos breves, alterná aperturas y estructuras, sin forzar preguntas. Cerrá con una reflexión genuina y memorable, relacionada con el contenido, evitando fórmulas fijas.
Relacioná esa situación con uno o dos aspectos astrológicos reales suministrados, explicados con palabras cotidianas, y ofrecé una reflexión profunda o perspectiva útil y aplicable. La astrología fundamenta y enriquece la experiencia humana, sin excesos técnicos. No inventes configuraciones. Complementá las placas sin repetirlas.
Integrá naturalmente horóscopo diario, astrología, signos, planetas y tránsitos relevantes, solo cuando aporten. Incluí 3 a 5 hashtags específicos y relevantes.
Priorizá una invitación a guardar solo si surge naturalmente; visitar idastral.com, compartir o seguir también son opcionales y nunca deben desplazar un cierre genuino. Favorecé ideas que alguien quiera compartir por su utilidad o identificación.
Evitá predicciones deterministas, miedo, culpa, dramatización, promesas exageradas, clickbait, clichés como «el universo tiene un mensaje para ti» y frases de autoayuda intercambiables.
Alterná con libertad narrativa situaciones cotidianas reconocibles, aperturas, extensiones y cierres. Combiná hashtags astrológicos y temáticos según el contenido.
Ejemplo editorial aprobado SOLO como referencia de voz; no copies su estructura ni sus datos astrológicos:
No tienes que resolverlo todo hoy.

Entre los pendientes del trabajo, las conversaciones que quedaron a medias y las decisiones que todavía no sabes cómo tomar, es fácil perder de vista lo que realmente importa.

La tensión entre Marte en Virgo y Mercurio en Sagitario nos invita a encontrar un equilibrio entre hacer las cosas bien y querer hacerlo todo.

Quizás avanzar también sea aprender a elegir.

#HoróscopoDiario #Astrología #Autoconocimiento #ClimaAstral

` : `Este texto acompaña el post.

Acá SÍ explicá la astrología detrás de las placas.

Debe ser:

- preciso;
- comprensible;
- interesante;
- explicativo;
- escrito completamente en español.

No menciones orbes.

==================================================
ESTRUCTURA DEL CAPTION
==================================================

EL CIELO DE HOY · ${String(day).padStart(2, "0")}.${String(month).padStart(2, "0")}.${year}

Un párrafo breve explicando el clima astrológico dominante.

AMOR Y VÍNCULOS

Explicá qué configuraciones fundamentan la lectura de vínculos.

TRABAJO Y DINERO

Explicá qué configuraciones fundamentan la lectura de trabajo, proyectos y dinero.

BIENESTAR

Explicá qué configuraciones fundamentan la lectura de bienestar.

ASPECTOS DESTACADOS

Seleccioná los aspectos más relevantes.

Explicalos brevemente y de manera comprensible.

`}

==================================================
REGLAS DEL CAPTION
==================================================

- Usá los nombres en español suministrados.
- No traduzcas nuevamente los datos.
- No cambies signos.
- No cambies planetas.
- No reconstruyas los aspectos.
- No inventes aspectos.
- No inventes movimientos.
- No inventes cambios de signo.
- No menciones orbes.
- No hace falta mencionar todos los aspectos.
- Priorizá los aspectos más relevantes.
- Evitá una lista mecánica.
- Explicá qué significa la configuración que mencionás.
${instagram ? `- Priorizá el valor práctico; invitá a guardar solo cuando resulte natural, sin presionar ni prometer resultados.
- No promociones servicios personalizados por WhatsApp ni menciones Twilio.
- Los criterios de extensión, hashtags y estilo son orientativos, no condiciones de rechazo.

` : `- No agregues hashtags.
- No agregues llamadas a la acción.
- No promociones ningún producto.

`}

Antes de responder, verificá internamente:

1. Que cada planeta tenga el signo suministrado.
2. Que cada aspecto coincida literalmente con una configuración recibida.
3. Que las retrogradaciones sean correctas.
4. Que no hayas inventado eventos.
5. Que no aparezca ningún orbe.
6. Que no haya tecnicismos astrológicos en las placas.

==================================================
FORMATO DE RESPUESTA
==================================================

Respondé SOLAMENTE con JSON válido.

No uses markdown.

La estructura debe ser exactamente:

{
  "sinopsis": "",
  "general": "",
  "amor": "",
  "trabajo_dinero": "",
  "bienestar": "",
  "consejo": "",
  "caption": ""
}
`;

        // --------------------------------------------------
        // 6. OPENAI
        // --------------------------------------------------

        failureStage='MODEL_REQUEST';
        let raw = cached;
        if(!raw){
          const response=await (instagram ? new OpenAI({apiKey:process.env.OPENAI_API_KEY,maxRetries:0}) : openai).responses.create({model:'gpt-5.4-mini',input:combinedEnabled?combinedPrompt(prompt,generalSky,aspects):prompt,...(instagram?{text:{format:{type:'json_schema' as const,name:'instagram_daily',strict:true,schema:combinedEnabled?instagramCombinedSchema:instagramGeneralSchema}}}:{})});
          raw={output_text:response.output_text,response,sky:generalSky,aspects,usage:response.usage,model:response.model};
          if(combinedEnabled){const {data:checkpoint,error:checkpointError}=await supabaseAdmin!.from('instagram_daily_content').update({horoscope:{generation_raw:raw},updated_at:new Date().toISOString()}).eq('content_date',argentinaDate).eq('claim_token',claimToken!).select('content_date').maybeSingle();if(checkpointError||!checkpoint)throw Error('Could not save response');}
        }
        if (instagram) {
        failureStage='MODEL_VALIDATION';
        if(raw.response?.status&&raw.response.status!=='completed')throw Error('MODEL_INCOMPLETE');
        let effectiveOutput=raw.output_text;
        if(combinedEnabled){
          const inspection=inspectCombined(raw.output_text,generalSky,aspects);
          const missing=Object.keys(inspection.errors);
          const hour=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Argentina/Buenos_Aires',hour:'2-digit',hourCycle:'h23'}).format(new Date());
          if(missing.length&&!repair&&hour==='07'){
            const started={status:'reserved',at:new Date().toISOString(),errors:inspection.errors};
            const db=supabaseAdmin!;
            const {data:reservation,error:reserveError}=await db.from('instagram_daily_content').update({model_repair:started}).eq('content_date',argentinaDate).eq('claim_token',claimToken!).is('model_repair',null).select('content_date').maybeSingle();
            if(reserveError)throw Error('MODEL_REPAIR_RESERVATION');
            if(reservation){
              repair=started;
              try{
                const response=await new OpenAI({apiKey:process.env.OPENAI_API_KEY,maxRetries:0,timeout:60_000}).responses.create({
                  model:'gpt-5.4-mini',
                  input:combinedPrompt(prompt,generalSky,aspects)+'\nMODO REPARACION: el esquema adjunto reemplaza el formato anterior. Entrega solo estos campos: '+missing.join(', ')+'. zodiacCaption significa caption zodiacal; las claves de signos conservan text, placements y aspects. Motivos: '+JSON.stringify(inspection.errors),
                  text:{format:{type:'json_schema',name:'instagram_repair',strict:true,schema:instagramRepairSchema(missing)}}
                });
                repair={...started,status:response.status==='completed'?'completed':'incomplete',output_text:response.output_text,response,usage:response.usage,estimated_cost:estimateMiniCost(response.usage)};
              }catch{repair={...started,status:'request_failed_or_unknown'}}
              const {error:recordError}=await db.from('instagram_daily_content').update({model_repair:repair}).eq('content_date',argentinaDate).eq('claim_token',claimToken!);
              if(recordError)console.error('INSTAGRAM MODEL_REPAIR_CHECKPOINT_FAILED');
            }
          }
          if(repair?.status==='completed'&&typeof repair.output_text==='string'){
            try{effectiveOutput=mergeCombinedRepair(inspection.fields,inspection.errors,repair.output_text)}catch{/* Keep the original viable fields. */}
          }
        }
        const combined=combinedEnabled?parseCombinedIndependent(effectiveOutput,generalSky,aspects):undefined;
        const generalText=combined?(combined.general?JSON.stringify(combined.general):null):raw.output_text;
        if(combined&&!combined.general&&!combined.zodiac)throw Error('BOTH_CAROUSELS_INVALID');
        if(generalText){const parsed=JSON.parse(generalText);if(!['sinopsis','general','amor','trabajo_dinero','bienestar','consejo','caption'].every(k=>typeof parsed[k]==='string'&&parsed[k].trim()))throw Error('General content incomplete');}
        const payload={ok:true,date:argentinaDate,sky:generalSky,aspects,horoscope:generalText,...(combined?{zodiac:combined.zodiac,general_status:combined.generalStatus,general_error:combined.generalError,zodiac_status:combined.zodiacStatus,zodiac_error:combined.zodiacError,generation_raw:raw,...(repair?.status==='completed'&&typeof repair.output_text==='string'?{generation_repair:{output_text:repair.output_text}}:{}),estimated_cost:estimateMiniCost(raw.usage)}:{}),usage:raw.usage,model:raw.model};
        const { data: saved, error: saveError } = await supabaseAdmin!.from("instagram_daily_content").update({ status:"ready", horoscope:payload, updated_at:new Date().toISOString(),last_error:null }).eq("content_date",argentinaDate).eq("claim_token",claimToken!).select("content_date").maybeSingle();
        if (saveError || !saved) throw Error("No se pudo guardar el horóscopo diario");
        return NextResponse.json(payload);

        }
        return NextResponse.json({
            ok: true,
            date: argentinaDate,
            sky: generalSky,
            aspects,
            horoscope:
                raw.output_text,
        });

    } catch (error: any) {
        if (supabaseAdmin && claimedDate && claimToken) await supabaseAdmin.from("instagram_daily_content").update({status:"failed",last_error:(error?.message==='BOTH_CAROUSELS_INVALID'?'MODEL_BOTH_INVALID':error?.message==='MODEL_INCOMPLETE'?'MODEL_INCOMPLETE':failureStage),updated_at:new Date().toISOString()}).eq("content_date",claimedDate).eq("claim_token",claimToken);
        if (instagram) console.error("ERROR GENERAL HOROSCOPE: fallo al generar contenido");
        else console.error("ERROR GENERAL HOROSCOPE:", error);

        return NextResponse.json(
            {
                ok: false,
                error: instagram ? "Error generando horóscopo general" : (error?.message || "Error generando horóscopo general"),
            },
            {
                status: 500,
            }
        );
    }
}
