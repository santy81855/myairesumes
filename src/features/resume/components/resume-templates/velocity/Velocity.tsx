"use client";
import { useRef } from "react";
import { Page, View, Document, StyleSheet } from "@react-pdf/renderer";
import { DraggableContainer } from "@/features/editor";
import { Section } from "@/features/resume";
import SectionContainerEditor from "../../section-container-editor/SectionContainerEditor";

type BasicProps = {
    document: any;
    isEditor?: boolean;
    isDownload?: boolean;
    isPreview?: boolean;
};

const Velocity = ({
    document,
    isEditor,
    isDownload,
    isPreview,
}: BasicProps) => {
    const templateRef = useRef(null);
    const { baseMarginSize: margin, baseSectionGap: sectionGap } = document.information.style;
    const pdfStyles = StyleSheet.create({
        page: { width: "100%", height: "100%" },
        pageContainer: {
            backgroundColor: "white",
            width: "100%",
            height: "100%",
            paddingLeft: margin,
            paddingRight: margin,
            paddingTop: margin,
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-start",
            alignItems: "center",
            gap: sectionGap,
            overflow: "hidden",
        },
    });

    if (isPreview) {
        return (
            <Document>
                <Page wrap={false} style={pdfStyles.page}>
                    <View
                        wrap={false}
                        style={pdfStyles.pageContainer}
                        ref={templateRef}
                    >
                        {document.information.sectionOrder[
                            document.information.currentPage - 1
                        ].map((section: string, index: number) => (
                            <Section
                                type="resume"
                                key={section + index.toString()}
                                sectionId={section}
                                document={document}
                                templateRef={templateRef}
                            />
                        ))}
                    </View>
                </Page>
            </Document>
        );
    }

    if (isEditor) {
        return (
            <Document>
                <Page wrap={false} style={pdfStyles.page}>
                    <View
                        wrap={false}
                        style={pdfStyles.pageContainer}
                        ref={templateRef}
                    >
                        {document.information.sectionOrder[
                            document.currentPage - 1
                        ].map((section: string, index: number) => {
                            return (
                                <DraggableContainer
                                    key={section + index.toString()}
                                    id={`${section}-${index}`}
                                    orderArray={
                                        document.information.sectionOrder[
                                            document.currentPage - 1
                                        ]
                                    }
                                    document={document}
                                >
                                    <SectionContainerEditor
                                        sectionId={section}
                                        document={document}
                                    >
                                        <Section
                                            type="resume"
                                            sectionId={section}
                                            document={document}
                                            templateRef={templateRef}
                                        />
                                    </SectionContainerEditor>
                                </DraggableContainer>
                            );
                        })}
                    </View>
                </Page>
            </Document>
        );
    }
    if (isDownload) {
        return (
            <Document title="Resume">
                {document.information.sectionOrder.map(
                    (array: string[], index: number) => (
                        <Page
                            wrap={false}
                            key={index}
                            style={pdfStyles.page}
                            size={[610, 789.4]}
                        >
                            <View wrap={false} style={pdfStyles.pageContainer}>
                                {array.map((section: string, index: number) => (
                                    <Section
                                        type="resume"
                                        key={section + index.toString()}
                                        sectionId={section}
                                        document={document}
                                    />
                                ))}
                            </View>
                        </Page>
                    )
                )}
            </Document>
        );
    }
};

export default Velocity;
