import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateMeetingDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  title!: string;

  @IsDateString({ strict: true })
  date!: string;

  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(254, { each: true })
  participants!: string[];
}
