"use client";
import SingleColumnTemplate, { type SingleColumnTemplateProps } from "../single-column/SingleColumnTemplate";
import { ledgerLabelWidth } from "@/features/editor/lib/templateLayout";

/** Section titles sit in a left label column; content flows on the right. */
const Ledger = (props: SingleColumnTemplateProps) => (
    <SingleColumnTemplate
        {...props}
        container={(style) => ({ paddingLeft: style.baseMarginSize + ledgerLabelWidth(props.document) })}
    />
);

export default Ledger;
