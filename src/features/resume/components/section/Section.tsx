"use client";
import { SectionConfig, CoverLetterSectionConfig } from "@/features/editor";

type SectionProps = {
    sectionId: string;
    document: any;
    templateRef?: React.RefObject<HTMLDivElement>;
    accentColumn?: boolean;
    type: string;
};

const Section = ({
    sectionId,
    document,
    templateRef,
    accentColumn,
    type,
}: SectionProps) => {
    const configure = type === "resume" ? SectionConfig : CoverLetterSectionConfig;
    const sectionConfig = configure({
        document,
        fontSize: document.information.style.baseFontSize,
        font: document.information.font,
        template: document.information.template,
        isDownload: !templateRef,
        accentColumn: !!accentColumn,
    });

    return (
        sectionConfig[sectionId as keyof typeof sectionConfig]?.component ??
        null
    );
};

Section.displayName = "Section";

export default Section;
