import Image from "next/image";
import type { ImageProps } from "next/image";
import type { JSX } from "react";

type ThemeImageProps = Omit<ImageProps, "src"> & {
  readonly srcLight: string;
  readonly srcDark: string;
};

export function ThemeImage(props: ThemeImageProps): JSX.Element {
  const { srcLight, srcDark, ...rest } = props;

  return (
    <>
      <Image {...rest} src={srcLight} className="imgLight" />
      <Image {...rest} src={srcDark} className="imgDark" />
    </>
  );
}
