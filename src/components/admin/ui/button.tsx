import {
  Button as BaseButton,
  type ButtonProps,
  buttonVariants as baseButtonVariants,
} from "@/components/ui/button";

// The panel uses one control height (32 px) for buttons and fields, the store keeps the shared defaults.
function Button({ size = "sm", ...props }: ButtonProps) {
  return <BaseButton size={size} {...props} />;
}

function buttonVariants(props?: Parameters<typeof baseButtonVariants>[0]) {
  return baseButtonVariants({ size: "sm", ...props });
}

export { Button, type ButtonProps, buttonVariants };
