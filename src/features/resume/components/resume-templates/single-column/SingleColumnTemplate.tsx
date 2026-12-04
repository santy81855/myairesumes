"use client";
import { useRef } from "react";
import { Page, View, Document, StyleSheet } from "@react-pdf/renderer";
import { DraggableContainer } from "@/features/editor";
import { Section } from "@/features/resume";
import SectionContainerEditor from "../../section-container-editor/SectionContainerEditor";

export type SingleColumnTemplateProps = {
    document: any;
    isEditor?: boolean;
    isDownload?: boolean;
    isPreview?: boolean;
};

type PageOptions = {
    /** Extra styles for the page's content view, from the document's style settings. */
    container?: (style: any) => Record<string, any>;
    /** Multiplier for the gap between sections. */
    gapScale?: number;
};

/** A one-column page with the three modes every template supports. */
const SingleColumnTemplate = ({ document, isEditor, isDownload, isPreview, container, gapScale = 1 }: SingleColumnTemplateProps & PageOptions) => {
    const templateRef = useRef(null);
    const style = document.information.style;
    const { baseMarginSize: margin, baseSectionGap: sectionGap } = style;
    const pdfStyles = StyleSheet.create({
        page: { width: "100%", height: "100%" },
        pageContainer: {
            backgroundColor: style.backgroundColor || "white",
            width: "100%",
            height: "100%",
            paddingLeft: margin,
            paddingRight: margin,
            paddingTop: margin,
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-start",
            alignItems: "center",
            gap: sectionGap * gapScale,
            overflow: "hidden",
            ...(container ? container(style) : {}),
        },
    });

    if (isPreview || isEditor) {
        const pageIndex = (isPreview ? document.information.currentPage : document.currentPage) - 1;
        const order: string[] = document.information.sectionOrder[pageIndex] ?? [];
        return (
            <Document>
                <Page wrap={false} style={pdfStyles.page}>
                    <View wrap={false} style={pdfStyles.pageContainer} ref={templateRef}>
                        {order.map((section, index) =>
                            isPreview ? (
                                <Section type="resume" key={section + index} sectionId={section} document={document} templateRef={templateRef} />
                            ) : (
                                <DraggableContainer key={section + index} id={`${section}-${index}`} orderArray={order} document={document}>
                                    <SectionContainerEditor sectionId={section} document={document}>
                                        <Section type="resume" sectionId={section} document={document} templateRef={templateRef} />
                                    </SectionContainerEditor>
                                </DraggableContainer>
                            )
                        )}
                    </View>
                </Page>
            </Document>
        );
    }
    if (isDownload) {
        return (
            <Document title="Resume">
                {document.information.sectionOrder.map((array: string[], pageIndex: number) => (
                    <Page wrap={false} key={pageIndex} style={pdfStyles.page} size={[610, 789.4]}>
                        <View wrap={false} style={pdfStyles.pageContainer}>
                            {array.map((section, index) => (
                                <Section type="resume" key={section + index} sectionId={section} document={document} />
                            ))}
                        </View>
                    </Page>
                ))}
            </Document>
        );
    }
    return null;
};

export default SingleColumnTemplate;
