import { Column, Entity, Index, PrimaryColumn } from "typeorm";

@Entity({ name: "workspaces" })
export class WorkspaceEntity {
  @PrimaryColumn()
  id!: string;

  @Column()
  @Index()
  name!: string;

  // WHY: non-unique by design — a user may create multiple workspaces
  // pointing at the same directory for different purposes (e.g. separate
  // threads / contexts rooted in the same repo). See IDEA.md "Core Model".
  @Column()
  @Index()
  cwd!: string;
}
