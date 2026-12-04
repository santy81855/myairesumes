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

const Luminary = ({
    document,
    isEditor,
    isDownload,
    isPreview,
}: BasicProps) => {
    const templateRef = useRef(null);
    const {
        baseMarginSize: margin,
        baseSectionGap: sectionGap,
        baseFontSize: fontSize,
    } = document.information.style;
    const pdfStyles = StyleSheet.create({
        page: { width: "100%", height: "100%" },
        pageContainer: {
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "center",
            overflow: "hidden",
        },
        extraPageContainer: {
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
        pageContainerLeft: {
            backgroundColor: "#fafafa",
            width: "30%",
            height: "100%",
            borderRightWidth: fontSize / 5,
            borderRightColor:
                document.information.style.accentBackgroundColor,
            borderRightStyle: "solid",
            paddingLeft: margin,
            paddingTop: margin,
            paddingRight: fontSize,
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-start",
            alignItems: "center",
            gap: sectionGap,
            overflow: "hidden",
        },
        pageContainerRight: {
            backgroundColor: "white",
            width: "70%",
            height: "100%",
            paddingLeft: fontSize,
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

    const cutArray = (
        arr: string[],
        condition: string,
        isLeft: boolean
    ): string[] => {
        if (arr.length === 0) return arr;
        if (!arr.includes(condition)) return arr;
        if (arr.indexOf(condition) === 0 && !isLeft) return [];
        if (arr.indexOf(condition) === arr.length - 1 && isLeft) return [];
        const index = arr.indexOf(condition);
        if (!isLeft) {
            return arr.slice(0, index);
        } else {
            return arr.slice(index + 1, arr.length);
        }
    };

    if (isPreview) {
        return (
            <Document>
                <Page wrap={false} style={pdfStyles.page}>
                    <View
                        wrap={false}
                        style={pdfStyles.pageContainer}
                        ref={templateRef}
                    >
                        <View wrap={false} style={pdfStyles.pageContainerLeft}>
                            {cutArray(
                                document.information.sectionOrder[
                                    document.currentPage - 1
                                ],
                                "colBreak",
                                true
                            ).map((section: string, index: number) => {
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
                        <View wrap={false} style={pdfStyles.pageContainerRight}>
                            {cutArray(
                                document.information.sectionOrder[
                                    document.currentPage - 1
                                ],
                                "colBreak",
                                false
                            ).map((section: string, index: number) => {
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
                        style={pdfStyles.extraPageContainer}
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

    if (isEditor && document && document.currentPage === 1) {
        return (
            <Document>
                <Page wrap={false} style={pdfStyles.page}>
                    <View
                        wrap={false}
                        style={pdfStyles.pageContainer}
                        ref={templateRef}
                    >
                        <View wrap={false} style={pdfStyles.pageContainerLeft}>
                            {cutArray(
                                document.information.sectionOrder[
                                    document.currentPage - 1
                                ],
                                "colBreak",
                                true
                            ).map((section: string, index: number) => {
                                const breakIndex =
                                    document.information.sectionOrder[
                                        document.currentPage - 1
                                    ].indexOf("colBreak");
                                return (
                                    <DraggableContainer
                                        key={section + index.toString()}
                                        id={`${section}-${
                                            breakIndex + 1 + index
                                        }`}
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
                        <View wrap={false} style={pdfStyles.pageContainerRight}>
                            {cutArray(
                                document.information.sectionOrder[
                                    document.currentPage - 1
                                ],
                                "colBreak",
                                false
                            ).map((section: string, index: number) => {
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
                        return index === 0 ? (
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
                                    >
                                        {cutArray(array, "colBreak", true).map(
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
                                    <View
                                        wrap={false}
                                        style={pdfStyles.pageContainerRight}
                                    >
                                        {cutArray(array, "colBreak", false).map(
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
                        ) : (
                            <Page
                                wrap={false}
                                key={index}
                                style={pdfStyles.page}
                                size={[610, 789.4]}
                            >
                                <View
                                    wrap={false}
                                    style={pdfStyles.extraPageContainer}
                                >
                                    {array.map(
                                        (section: string, index: number) => {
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
                            </Page>
                        );
                    }
                )}
            </Document>
        );
    }
};

export default Luminary;
