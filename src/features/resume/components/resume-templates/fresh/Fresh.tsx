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

const Fresh = ({ document, isEditor, isDownload, isPreview }: BasicProps) => {
    const templateRef = useRef(null);
    const { baseMarginSize: margin, baseSectionGap: sectionGap } = document.information.style;
    const pdfStyles = StyleSheet.create({
        page: { width: "100%", height: "100%" },
        pageContainer: {
            width: "100%",
            backgroundColor: "white",
            height: "100%",
            display: "flex",
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "center",
            overflow: "hidden",
        },
        pageContainerLeft: {
            backgroundColor:
                document.information.style.accentBackgroundColor,
            width: "2%",
            height: "100%",
        },
        pageContainerRight: {
            backgroundColor: "white",
            width: "98%",
            height: "100%",
            paddingLeft: margin,
            paddingTop: margin,
            paddingRight: margin,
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
                        <View
                            wrap={false}
                            style={pdfStyles.pageContainerLeft}
                        ></View>
                        <View wrap={false} style={pdfStyles.pageContainerRight}>
                            {document.information.sectionOrder[
                                document.currentPage - 1
                            ].map((section: string, index: number) => {
                                return (
                                    <Section
                                        type="resume"
                                        key={section + index.toString()}
                                        sectionId={section}
                                        document={document}
                                        templateRef={templateRef}
                                    />
                                );
                            })}
                        </View>
                    </View>
                </Page>
            </Document>
        );
    }

    if (isEditor && document && document.currentPage > 1) {
        return (
            <Document>
                <Page wrap={false} style={pdfStyles.page}>
                    <View
                        wrap={false}
                        style={pdfStyles.pageContainer}
                        ref={templateRef}
                    >
                        <View
                            wrap={false}
                            style={pdfStyles.pageContainerLeft}
                        ></View>
                        <View wrap={false} style={pdfStyles.pageContainerRight}>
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
                    </View>
                </Page>
            </Document>
        );
    }

    if (isEditor && document && document.currentPage === 1) {
        return (
            <Document>
                <Page wrap={false} style={pdfStyles.page}>
                    <View
                        wrap={false}
                        style={pdfStyles.pageContainer}
                        ref={templateRef}
                    >
                        <View
                            wrap={false}
                            style={pdfStyles.pageContainerLeft}
                        ></View>
                        <View wrap={false} style={pdfStyles.pageContainerRight}>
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
                    </View>
                </Page>
            </Document>
        );
    }

    if (isDownload) {
        return (
            <Document title="Resume">
                {document.information.sectionOrder.map(
                    (array: string[], index: number) => {
                        return (
                            <Page
                                wrap={false}
                                key={index}
                                style={pdfStyles.page}
                                size={[610, 789.4]}
                            >
                                <View
                                    wrap={false}
                                    style={pdfStyles.pageContainer}
                                >
                                    <View
                                        wrap={false}
                                        style={pdfStyles.pageContainerLeft}
                                    ></View>
                                    <View
                                        wrap={false}
                                        style={pdfStyles.pageContainerRight}
                                    >
                                        {array.map(
                                            (
                                                section: string,
                                                index: number
                                            ) => {
                                                return (
                                                    <Section
                                                        type="resume"
                                                        key={
                                                            section +
                                                            index.toString()
                                                        }
                                                        sectionId={section}
                                                        document={document}
                                                    />
                                                );
                                            }
                                        )}
                                    </View>
                                </View>
                            </Page>
                        );
                    }
                )}
            </Document>
        );
    }
};

export default Fresh;
