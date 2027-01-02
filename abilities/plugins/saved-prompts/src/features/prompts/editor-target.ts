export type PromptEditorTarget =
	| { readonly kind: "new" }
	| { readonly kind: "edit" | "delete"; readonly id: string };
