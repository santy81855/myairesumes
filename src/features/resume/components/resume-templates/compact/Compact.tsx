"use client";
import SingleColumnTemplate, { type SingleColumnTemplateProps } from "../single-column/SingleColumnTemplate";

/** Dense one-column layout that fits more on a page. */
const Compact = (props: SingleColumnTemplateProps) => <SingleColumnTemplate {...props} gapScale={0.6} />;

export default Compact;
