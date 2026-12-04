"use client";
// Section pieces for the Ledger, Timeline, Executive and Compact templates.
// Only react-pdf primitives and styles both the PDF and the editor support.
import { Text, View } from "@react-pdf/renderer";
import { formatDateMonthYear, formatDateMonYear, sortObjectArrayByDateEnd } from "@/lib/date";
import { ledgerLabelWidth, PAGE_WIDTH, timelineColumns } from "@/features/editor/lib/templateLayout";

type Data = {
    document: any;
    fontSize: any;
    font: string;
    template: string;
    accentColumn: boolean;
    isDownload: boolean;
    styles: any;
};

export const NEW_TEMPLATES = ["ledger", "timeline", "executive", "compact"];

const info = (data: Data) => data.document.information;
const accent = (data: Data) => info(data).style.accentBackgroundColor;
const textColor = (data: Data) => info(data).style.textColor;

/** "Jan 2020 – Present", following the section's date settings. */
const dateRange = (item: any, edit: any) => {
    const format = edit?.dateFormat === "long" ? formatDateMonthYear : formatDateMonYear;
    const end = item.endDate === "Present" ? "Present" : format(item.endDate);
    return edit?.showStartDate ? `${format(item.startDate)} - ${end}` : end;
};

const contactItems = (data: Data) => {
    const { contactInfo, sectionEdit } = info(data);
    return [
        contactInfo?.email,
        sectionEdit?.contact?.showPhone && contactInfo?.phone,
        sectionEdit?.contact?.showWebsite && contactInfo?.website,
    ].filter(Boolean) as string[];
};

const small = (data: Data, ratio = 1) => ({ ...data.styles.small, fontSize: data.fontSize * 0.8 * ratio });

/**
 * A thin line. In the PDF it is a filled box. On screen the box only reserves the space
 * (so the layout still matches the PDF) and a child paints it at least one screen pixel
 * thick: a box under a pixel tall can round to nothing, most often in small previews.
 */
const Rule = ({ data, style, color, thickness, vertical = false }: { data: Data; style?: Record<string, any>; color: string; thickness: number; vertical?: boolean }) => {
    const size = vertical ? { width: thickness } : { height: thickness };
    if (data.isDownload) return <View style={{ ...style, ...size, backgroundColor: color }} />;
    // ScaledPage sets --page-scale; 1px / scale is one screen pixel on the page (1.1 leaves room
    // for the browser rounding sizes down to 1/64 px).
    const paint = `max(${thickness}px, calc(1.1px / var(--page-scale, 1)))`;
    return (
        <View data-rule={vertical ? "vertical" : "horizontal"} style={{ ...style, ...size }}>
            <View
                style={vertical
                    ? { position: "absolute", top: 0, bottom: 0, left: 0, width: paint, backgroundColor: color }
                    : { position: "absolute", left: 0, right: 0, top: 0, height: paint, backgroundColor: color }}
            />
        </View>
    );
};

// ---------- titles ----------

export const newTemplateTitle = (data: Data & { title: string }) => {
    const { styles, fontSize, title, document } = data;
    switch (data.template) {
        case "ledger": {
            const label = ledgerLabelWidth(document);
            // The title hangs in the label column from a zero-height anchor. An absolute child
            // placed directly in the section would count toward react-pdf's flex gaps (but not
            // the browser's), so the anchor is in flow and its gap is cancelled with a margin.
            return (
                <View style={{ width: "100%", height: 0, position: "relative", marginBottom: -fontSize / 4 }}>
                    <Text
                        style={{
                            ...styles.small,
                            position: "absolute",
                            left: -label,
                            top: 0,
                            width: label - fontSize,
                            fontSize: fontSize * 0.7,
                            ...styles.bold,
                            ...styles.uppercase,
                            color: accent(data),
                        }}
                    >
                        {title}
                    </Text>
                </View>
            );
        }
        case "timeline":
            return (
                <Text style={{ ...styles.small, ...styles.width100, ...styles.bold, ...styles.uppercase, fontSize: fontSize * 0.85, color: accent(data), ...styles.marginBottomSmall }}>
                    {title}
                </Text>
            );
        case "executive":
            return (
                <>
                    <DoubleRule data={data} />
                    <Text style={{ ...styles.small, ...styles.width100, ...styles.textCenter, ...styles.uppercase, fontSize: fontSize * 0.75, ...styles.textColor, ...styles.marginBottomSmall }}>
                        {title}
                    </Text>
                </>
            );
        case "compact":
            return (
                <View style={{ ...styles.width100, display: "flex", flexDirection: "row", alignItems: "center", gap: fontSize / 2 }}>
                    <Text style={{ ...styles.small, ...styles.bold, ...styles.uppercase, fontSize: fontSize * 0.8, color: accent(data) }}>{title}</Text>
                    <Rule data={data} style={{ flexGrow: 1 }} thickness={Math.max(0.5, fontSize / 20)} color={accent(data)} />
                </View>
            );
        default:
            return null;
    }
};

const DoubleRule = ({ data }: { data: Data }) => {
    const line = { data, style: { width: "100%" }, thickness: Math.max(0.5, data.fontSize / 24), color: textColor(data) };
    return (
        <View style={{ width: "100%", display: "flex", flexDirection: "column", gap: data.fontSize / 6 }}>
            <Rule {...line} />
            <Rule {...line} />
        </View>
    );
};

// ---------- headers ----------

export const newTemplateHeaders = (data: Data) => {
    const { styles, fontSize, document } = data;
    if (!fontSize) return {};
    const i = info(data);
    const ratio = i.sectionEdit?.header?.fontRatio ?? 1;
    const name = `${i.firstName ?? ""} ${i.lastName ?? ""}`.trim();
    const showPosition = i.sectionEdit?.header?.showPosition;
    const contact = contactItems(data);
    const keyWords = ["header", "name", "position", "title", "contact"];
    const margin = Number(i.style.baseMarginSize) || 0;

    const ledgerLabel = ledgerLabelWidth(document);
    return {
        headerLedger: {
            name: "Ledger Header",
            description: "Name on the left, contact details on the right, and a rule underneath. Made to match the Ledger template.",
            keyWords: [...keyWords, "ledger"],
            component: (
                // Spans the label column too: the page is padded by it for the other sections.
                <View style={{ ...styles.sectionContainer, marginLeft: -ledgerLabel, width: PAGE_WIDTH - 2 * margin, alignItems: "stretch" }}>
                    <View style={{ display: "flex", flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: fontSize }}>
                        <View style={{ display: "flex", flexDirection: "column", gap: fontSize / 8, flexShrink: 1 }}>
                            <Text style={{ ...styles.small, ...styles.bold, fontSize: fontSize * 1.6 * ratio, ...styles.textColor }}>{name}</Text>
                            {showPosition && <Text style={{ ...small(data, ratio), color: accent(data) }}>{i.position}</Text>}
                        </View>
                        <View style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: fontSize / 10 }}>
                            {contact.map((item) => (
                                <Text key={item} style={{ ...small(data, ratio), ...styles.textRight }}>{item}</Text>
                            ))}
                        </View>
                    </View>
                    <Rule data={data} style={{ width: "100%" }} thickness={Math.max(0.5, fontSize / 16)} color={textColor(data)} />
                </View>
            ),
        },
        headerTimeline: {
            name: "Timeline Header",
            description: "A centered header with your name, position and contact details on one line. Made to match the Timeline template.",
            keyWords: [...keyWords, "timeline", "centered"],
            component: (
                <View style={styles.sectionContainer}>
                    <Text style={{ ...styles.small, ...styles.bold, fontSize: fontSize * 1.5 * ratio, ...styles.textColor }}>{name}</Text>
                    {showPosition && <Text style={{ ...small(data, ratio * 1.1), color: accent(data) }}>{i.position}</Text>}
                    <Text style={{ ...small(data, ratio), ...styles.textCenter }}>{contact.join("  ·  ")}</Text>
                </View>
            ),
        },
        headerExecutive: {
            name: "Executive Header",
            description: "A centered, letter-spaced name with your contact details beneath. Made to match the Executive template.",
            keyWords: [...keyWords, "executive", "formal"],
            component: (
                <View style={styles.sectionContainer}>
                    <Text style={{ ...styles.small, ...styles.uppercase, fontSize: fontSize * 1.7 * ratio, ...styles.textColor, ...styles.textCenter }}>{name}</Text>
                    {showPosition && <Text style={{ ...small(data, ratio), ...styles.uppercase, ...styles.textCenter }}>{i.position}</Text>}
                    <Text style={{ ...small(data, ratio), ...styles.textCenter }}>{contact.join("   |   ")}</Text>
                </View>
            ),
        },
        headerCompact: {
            name: "Compact Header",
            description: "Name and position on one line with contact details below. Made to match the Compact template.",
            keyWords: [...keyWords, "compact"],
            component: (
                <View style={{ ...styles.sectionContainer, alignItems: "flex-start", gap: fontSize / 8 }}>
                    <View style={{ display: "flex", flexDirection: "row", alignItems: "flex-end", gap: fontSize * 0.6, flexWrap: "wrap" }}>
                        <Text style={{ ...styles.small, ...styles.bold, fontSize: fontSize * 1.4 * ratio, ...styles.textColor }}>{name}</Text>
                        {showPosition && <Text style={{ ...small(data, ratio * 1.05), color: accent(data) }}>{i.position}</Text>}
                    </View>
                    <Text style={small(data, ratio)}>{contact.join("  |  ")}</Text>
                </View>
            ),
        },
    };
};

// ---------- skills grid (Executive) ----------

export const skillsGrid = (data: Data) => {
    const { styles, fontSize } = data;
    const ratio = info(data).sectionEdit?.skills?.fontRatio ?? 1;
    const skills: string[] = info(data).skillArray ?? [];
    const rows: string[][] = [];
    for (let i = 0; i < skills.length; i += 3) rows.push(skills.slice(i, i + 3));
    return {
        name: "Skills - Three-Column Grid",
        description: "Your skills as a 'Core Competencies' grid of three columns. Made to match the Executive template.",
        keyWords: ["skills", "abilities", "strengths", "grid", "competencies", "executive"],
        component: fontSize ? (
            <View style={styles.sectionContainer}>
                {getTitle(data, "Core Competencies")}
                <View style={{ width: "100%", display: "flex", flexDirection: "column", gap: fontSize / 3 }}>
                    {rows.map((row, r) => (
                        <View key={r} style={{ width: "100%", display: "flex", flexDirection: "row" }}>
                            {[0, 1, 2].map((c) => (
                                <View key={c} style={{ ...styles.bulletItem, width: "33.333%", paddingRight: fontSize / 2 }}>
                                    {row[c] !== undefined && (
                                        <>
                                            <View style={styles.bullet} />
                                            <Text style={{ ...small(data, ratio), flexShrink: 1 }}>{row[c]}</Text>
                                        </>
                                    )}
                                </View>
                            ))}
                        </View>
                    ))}
                </View>
            </View>
        ) : null,
    };
};

const getTitle = (data: Data, title: string) => newTemplateTitle({ ...data, title });

// ---------- timeline entries ----------

type TimelineEntry = { key: string; start: string; end: string; content: JSX.Element };

const TimelineList = ({ data, entries }: { data: Data; entries: TimelineEntry[] }) => {
    const { fontSize } = data;
    const columns = timelineColumns(fontSize);
    const dot = Math.max(4, Math.round(fontSize * 0.55));
    const dotTop = Math.round(fontSize * 0.25);
    const lineWidth = Math.max(1, fontSize / 10);
    const lineLeft = (columns.rail - lineWidth) / 2;
    const line = { position: "absolute" as const, left: lineLeft, opacity: 0.45 };
    const rail = (style: Record<string, any>) => <Rule data={data} vertical thickness={lineWidth} color={accent(data)} style={{ ...line, ...style }} />;
    return (
        <View style={data.styles.arrayContainer}>
            {entries.map((entry, index) => (
                <View key={entry.key} style={{ width: "100%", display: "flex", flexDirection: "row", alignItems: "stretch" }}>
                    <View style={{ width: columns.date, display: "flex", flexDirection: "column", alignItems: "flex-end", paddingRight: fontSize / 3, gap: fontSize / 10 }}>
                        <Text style={{ ...small(data, 0.9), ...data.styles.textRight }}>{entry.end}</Text>
                        {entry.start ? <Text style={{ ...small(data, 0.9), ...data.styles.textRight, opacity: 0.7 }}>{entry.start}</Text> : null}
                    </View>
                    <View style={{ width: columns.rail, position: "relative" }}>
                        {index > 0 && rail({ top: 0, height: dotTop + dot / 2 })}
                        {index < entries.length - 1 && rail({ top: dotTop + dot / 2, bottom: 0 })}
                        <View style={{ position: "absolute", top: dotTop, left: (columns.rail - dot) / 2, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: accent(data) }} />
                    </View>
                    <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, display: "flex", flexDirection: "column", gap: fontSize / 4, paddingBottom: index < entries.length - 1 ? fontSize : 0 }}>
                        {entry.content}
                    </View>
                </View>
            ))}
        </View>
    );
};

const bullets = (data: Data, items: string[], ratio: number) =>
    items?.length ? (
        <View style={data.styles.bulletItemContainer}>
            {items.map((bullet, index) => (
                <View key={index} style={data.styles.bulletItem}>
                    <View style={data.styles.bullet} />
                    <Text style={{ ...data.styles.bulletText, ...small(data, ratio) }}>{bullet}</Text>
                </View>
            ))}
        </View>
    ) : null;

const splitDates = (item: any, edit: any) => {
    const format = edit?.dateFormat === "long" ? formatDateMonthYear : formatDateMonYear;
    return {
        end: item.endDate === "Present" ? "Present" : format(item.endDate),
        start: edit?.showStartDate ? format(item.startDate) : "",
    };
};

export const timelineExperience = (data: Data) => {
    const edit = info(data).sectionEdit.experience;
    const ratio = edit.fontRatio;
    const entries = sortObjectArrayByDateEnd(info(data).experienceArray, -1).map((item: any, index: number) => ({
        key: String(index),
        ...splitDates(item, edit),
        content: (
            <>
                <Text style={{ ...small(data, ratio), ...data.styles.bold }}>{item.position}</Text>
                <Text style={{ ...small(data, ratio), color: accent(data) }}>{item.company}</Text>
                {edit.showSummary && item.summary ? <Text style={small(data, ratio)}>{item.summary}</Text> : null}
                {bullets(data, item.bullets, ratio)}
            </>
        ),
    }));
    return (
        <View style={data.styles.sectionContainer} id="experiencePdf">
            {getTitle(data, "Experience")}
            <TimelineList data={data} entries={entries} />
        </View>
    );
};

export const timelineEducation = (data: Data) => {
    const edit = info(data).sectionEdit.education;
    const ratio = edit.fontRatio;
    const entries = sortObjectArrayByDateEnd(info(data).educationArray, -1).map((item: any, index: number) => ({
        key: String(index),
        ...splitDates(item, edit),
        content: (
            <>
                <Text style={{ ...small(data, ratio), ...data.styles.bold }}>{item.schoolName}</Text>
                <Text style={small(data, ratio)}>{item.degreeType} in {item.degreeField}</Text>
                {edit.showGpa && item.gpa ? <Text style={small(data, ratio)}>GPA: {item.gpa}</Text> : null}
                {edit.showBullets ? bullets(data, item.bullets, ratio) : null}
            </>
        ),
    }));
    return (
        <View style={data.styles.sectionContainer} id="educationPdf">
            {getTitle(data, "Education")}
            <TimelineList data={data} entries={entries} />
        </View>
    );
};

// ---------- compact experience ----------

export const compactExperience = (data: Data) => {
    const edit = info(data).sectionEdit.experience;
    const ratio = edit.fontRatio;
    return (
        <View style={data.styles.sectionContainer} id="experiencePdf">
            {getTitle(data, "Experience")}
            <View style={data.styles.arrayContainer}>
                {sortObjectArrayByDateEnd(info(data).experienceArray, -1).map((item: any, index: number) => (
                    <View key={index} style={data.styles.arrayItem}>
                        <View style={{ ...data.styles.rowSpaceBetween, gap: data.fontSize }}>
                            <Text style={{ ...small(data, ratio), flexShrink: 1 }}>
                                <Text style={data.styles.bold}>{item.company}</Text>
                                {item.position ? `, ${item.position}` : ""}
                            </Text>
                            <Text style={small(data, ratio)}>{dateRange(item, edit)}</Text>
                        </View>
                        {edit.showSummary && item.summary ? <Text style={small(data, ratio)}>{item.summary}</Text> : null}
                        {bullets(data, item.bullets, ratio)}
                    </View>
                ))}
            </View>
        </View>
    );
};
